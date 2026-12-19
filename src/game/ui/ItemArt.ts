// ITEM ART: every item the UI shows (consumables, shop wares, gear, guns, the purse coin,
// rarity gems) is an illustration of its real 3D model, drawn the way a skilled card
// illustrator would ink and paint it:
//  1. the model is photographed in a small studio at a 3/4 hero angle (warm key light from
//     the upper left, a rim from behind, a soft sky/floor fill and a studio environment for
//     metal), supersampled, with its depth kept;
//  2. GEOMETRY pass: smooth surface normals rebuilt from the depth (wide enough that voxel
//     steps vanish), and how much each point faces the key light;
//  3. PAINT pass: a Kuwahara filter turns the render into flat paint patches, the values
//     are posterised into soft painted steps, and a painted form ramp from the smooth normals
//     lays two to three tones (a cool shadow, the local colour, a warm light plane) and a
//     cream highlight; every colour is pulled toward one limited, harmonious desert palette;
//  4. INK pass: a confident contour (heavy on the shadow side, tapering to a point and lifting
//     off along the lit side, with a slow hand wobble and pressure), thin inner lines from
//     depth breaks, creases and colour boundaries, hatching across the core shadow
//     (cross-hatched in its depth), the paint laid a hair off the line and bleeding a little
//     past it like a wash, a lit-edge highlight, a hatched contact shadow pool and paper
//     grain, all on the piece's own plate: a deckled paper disc with a broken inked ring and a
//     hatched shade crescent.
// The result is box-filtered down to the asked size. Pictures are made lazily (one per
// frame, pumped from the engine's update) or synchronously with now(), and cached per
// key and size tier. Line weights are set in output pixels, so a small tier keeps bold,
// readable lines instead of a shrunk big picture.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { makeVoxelMaterial, type VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { buildRigGeo, RigInstance, type RigSpec } from '../../engine/voxel/Rig';
import type { VoxelModel } from '../../engine/voxel/VoxelModel';
import { consumable } from '../models/characters/consumables';
import { modelEntry } from '../models/lookup';
import { levelGem } from '../models/props/tarot';
import { buildGearDisplay, GEAR, gearGlassMaterial } from '../player/Equipment';
import { DEFAULT_FIT, GEAR_VS, gearDisplayParts, gearPieces, referenceParts } from '../models/props/gear';
import { buildWeaponRig } from '../player/Weapons';
import { ITEMS, type ItemId } from '../player/Items';
import type { GearId } from '../player/Equipment';
import type { GunId } from '../meta/Blueprints';
import { PAL } from './kit/Palette';

// ------------------------------------------------------------------ shaders
const QUAD_VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const NOISE = /* glsl */ `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
`;

/** smooth normals from depth + key-light facing */
const GEO_FS = /* glsl */ `
#include <packing>
uniform sampler2D tDepth;
uniform vec2 uRes, uTan;
uniform float uNear, uFar, uRN, uJump;
uniform vec3 uKey;
float dep(vec2 px){ return texture2D(tDepth, px / uRes).r; }
vec3 vpos(vec2 px){
  float vz = perspectiveDepthToViewZ(dep(px), uNear, uFar);
  vec2 ndc = px / uRes * 2.0 - 1.0;
  return vec3(ndc * uTan * (-vz), vz);
}
bool solid(vec2 px){ return dep(px) < 0.99999; }
/** a surface derivative over offset o that never reaches across a depth break */
vec3 dif(vec2 p, vec2 o, vec3 P0){
  bool a = solid(p + o), b = solid(p - o);
  vec3 A = a ? vpos(p + o) : P0, B = b ? vpos(p - o) : P0;
  a = a && abs(A.z - P0.z) < uJump;
  b = b && abs(B.z - P0.z) < uJump;
  if (a && b) return A - B;
  if (a) return A - P0;
  if (b) return P0 - B;
  return vec3(0.0);
}
void main(){
  vec2 p = gl_FragCoord.xy;
  if (!solid(p)) { gl_FragColor = vec4(0.5, 0.5, 0.75, 0.0); return; }
  vec3 P0 = vpos(p);
  vec3 n = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float r = uRN * (k == 0 ? 1.0 : k == 1 ? 0.6 : 0.33);
    vec3 dx = dif(p, vec2(r, 0.0), P0), dy = dif(p, vec2(0.0, r), P0);
    vec3 c = cross(dx, dy);
    if (dot(c, c) > 1e-14) n += normalize(c) * (k == 0 ? 1.0 : 0.7);
  }
  n = dot(n, n) > 1e-8 ? normalize(n) : vec3(0.0, 0.0, 1.0);
  if (n.z < 0.0) n = -n;
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, dot(n, uKey) * 0.5 + 0.5, 1.0);
}`;

/** Kuwahara paint, soft posterised values, form shadow, warm/cool shift, palette pull */
const PAINT_FS = /* glsl */ `
uniform sampler2D tColor, tGeo;
uniform vec2 uRes;
uniform float uExpo, uPalK, uKR, uBands, uRB;
uniform vec3 uShade, uLightT;
uniform vec3 uPal[24];
${NOISE}
vec3 tone(vec3 c){
  c *= uExpo;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
vec4 S(vec2 px){
  vec4 c = texture2D(tColor, px / uRes);
  if (c.a < 0.004) return vec4(0.0);
  return vec4(tone(c.rgb / c.a), c.a);
}
void main(){
  vec2 p = gl_FragCoord.xy;
  vec4 c0 = S(p);
  // coverage with the voxel steps rounded off (a soft disc of radius uRB): the contour an illustrator would draw
  float cov = c0.a * 2.0;
  for (int i = 0; i < 8; i++) {
    float an = float(i) * 0.7853982;
    cov += texture2D(tColor, (p + vec2(cos(an), sin(an)) * uRB) / uRes).a;
    cov += texture2D(tColor, (p + vec2(cos(an + 0.39), sin(an + 0.39)) * uRB * 0.5) / uRes).a * 0.5;
  }
  cov /= 14.0;
  if (cov < 0.004) { gl_FragColor = vec4(0.0); return; }
  // 4-sector Kuwahara over the solid samples
  vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
  vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
  float n0 = 0.0, n1 = 0.0, n2 = 0.0, n3 = 0.0;
  for (int j = -3; j <= 3; j++)
    for (int i = -3; i <= 3; i++) {
      vec2 o = vec2(float(i), float(j)) * (uKR / 3.0);
      vec4 s = S(p + o);
      float w = step(0.5, s.a);
      vec3 v = s.rgb, v2 = v * v;
      if (i <= 0 && j <= 0) { m0 += v * w; s0 += v2 * w; n0 += w; }
      if (i >= 0 && j <= 0) { m1 += v * w; s1 += v2 * w; n1 += w; }
      if (i <= 0 && j >= 0) { m2 += v * w; s2 += v2 * w; n2 += w; }
      if (i >= 0 && j >= 0) { m3 += v * w; s3 += v2 * w; n3 += w; }
    }
  vec3 col = c0.a > 0.004 ? c0.rgb : (m0 + m1 + m2 + m3) / max(1.0, n0 + n1 + n2 + n3);
  float best = 1e9;
  if (n0 > 2.0) { vec3 m = m0 / n0; vec3 v = s0 / n0 - m * m; float t = v.r + v.g + v.b; if (t < best) { best = t; col = m; } }
  if (n1 > 2.0) { vec3 m = m1 / n1; vec3 v = s1 / n1 - m * m; float t = v.r + v.g + v.b; if (t < best) { best = t; col = m; } }
  if (n2 > 2.0) { vec3 m = m2 / n2; vec3 v = s2 / n2 - m * m; float t = v.r + v.g + v.b; if (t < best) { best = t; col = m; } }
  if (n3 > 2.0) { vec3 m = m3 / n3; vec3 v = s3 / n3 - m * m; float t = v.r + v.g + v.b; if (t < best) { best = t; col = m; } }
  // soft painted value steps (a little of the gradient survives, so it reads painted, not flat)
  float l = luma(col);
  float t = l * uBands;
  float lq = (floor(t) + smoothstep(0.3, 0.7, fract(t))) / uBands;
  lq = mix(l, lq, 0.62);
  col *= (lq + 0.03) / (l + 0.03);
  // the painted form ramp from the smooth surface, laid as a painter would: a cool shadow tone, the local colour, a
  // warm light plane where the surface turns to the key, and a cream highlight on the brightest turn
  vec4 g = texture2D(tGeo, p / uRes);
  float k = g.b * 2.0 - 1.0;
  float lit = smoothstep(-0.12, 0.08, k);
  float plane = smoothstep(0.4, 0.55, k);
  float hl = smoothstep(0.8, 0.9, k) * smoothstep(0.3, 0.6, luma(col));
  col *= mix(0.64, 1.0, lit);
  col = mix(col * uShade, col, clamp(lit * 0.8 + smoothstep(0.3, 0.7, lq) * 0.3, 0.0, 1.0));
  col = mix(col, col * uLightT * 1.07, plane * 0.8);
  col = mix(col, vec3(1.0, 0.92, 0.74), hl * 0.4);
  // pull toward the limited palette (nearest swatch, weighted for the eye)
  vec3 bp = col; float bd = 1e9;
  for (int i = 0; i < 24; i++) {
    vec3 d = uPal[i] - col;
    float dd = dot(d * d, vec3(0.3, 0.55, 0.15));
    if (dd < bd) { bd = dd; bp = uPal[i]; }
  }
  col = mix(col, bp, uPalK);
  // a touch richer in the midtones, quieter in the deep shade
  float L2 = luma(col);
  col = mix(vec3(L2), col, mix(0.82, 1.12, smoothstep(0.12, 0.5, L2)));
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), cov);
}`;

/** the plate, contours, inner lines, hatching, the wash bleed, rim highlight, contact shadow pool, paper grain */
const INK_FS = /* glsl */ `
#include <packing>
uniform sampler2D tPaint, tGeo, tDepth;
uniform vec2 uRes, uLight2;
uniform float uPx, uNear, uFar, uThin, uThick, uDepthThr, uSeed, uHatch, uHatchA, uInner, uPoolH;
uniform vec3 uInk, uRimC;
uniform vec4 uPool, uPlate;
${NOISE}
float A(vec2 px){ return texture2D(tPaint, px / uRes).a; }
float VZ(vec2 px){ float d = texture2D(tDepth, px / uRes).r; return d > 0.99999 ? -1e4 : perspectiveDepthToViewZ(d, uNear, uFar); }
vec3 N(vec2 px){ vec2 xy = texture2D(tGeo, px / uRes).xy * 2.0 - 1.0; return vec3(xy, sqrt(max(0.0, 1.0 - dot(xy, xy)))); }
vec4 over(vec4 top, vec4 under){
  float a = top.a + under.a * (1.0 - top.a);
  if (a < 1e-5) return vec4(0.0);
  return vec4((top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / a, a);
}
/** one set of parallel strokes (spacing sp output px along d), broken into dashes, wobbling a little */
float strokes(vec2 h, vec2 d, float sp, float wide, float sd){
  float u = dot(h, d) / sp;
  float f = abs(fract(u + 0.14 * vnoise(h * 0.2 + sd)) - 0.5) * 2.0;
  float l = 1.0 - smoothstep(wide * 0.5, wide * 0.5 + 0.7, (1.0 - f) * sp * 0.5);
  float seg = smoothstep(0.26, 0.4, vnoise(vec2(floor(u) * 3.7, dot(h, vec2(-d.y, d.x)) * 0.14) + uSeed + sd));
  return l * seg;
}
void main(){
  vec2 p = gl_FragCoord.xy;
  vec2 h = p / uPx; // output pixels
  // the hand: every line is traced a hair off the true edge, drifting slowly along it
  vec2 wob = (vec2(vnoise(h * 0.13 + uSeed), vnoise(h * 0.13 + uSeed + 31.7)) - 0.5) * 1.1 * uPx;
  vec2 q = p + wob;
  float a0 = A(q);
  bool inside = a0 >= 0.32;
  // ---- signed distance to the silhouette (16 directions, half-pixel steps) and the outward normal
  float best = 1e4; vec2 bdir = vec2(0.0);
  float stepL = 0.5 * uPx;
  for (int i = 0; i < 16; i++) {
    float ang = float(i) * 0.39269908 + 0.19;
    vec2 d = vec2(cos(ang), sin(ang));
    for (int s = 1; s <= 12; s++) {
      float r = float(s) * stepL;
      if (r > best) break;
      float a = A(q + d * r);
      if ((a >= 0.32) != inside) { best = r; bdir = d; break; }
    }
  }
  vec2 nOut = inside ? bdir : -bdir;
  float sd = inside ? -best : best;
  float side = dot(nOut, -uLight2);
  float press = 0.82 + 0.36 * vnoise(h * 0.09 + uSeed * 3.1);
  // lost and found: along the lit side the stroke thins to a point and lifts off the paper now and then
  float lift = smoothstep(0.44, 0.74, vnoise(h * 0.075 + uSeed * 2.3)) * (1.0 - smoothstep(-0.45, 0.2, side));
  float w = mix(uThin, uThick, smoothstep(-0.55, 0.75, side)) * press * mix(1.0, 0.1, lift) * uPx;
  float sil = 0.0;
  if (best < 1e3) {
    float wo = w * 0.62, wi = w * 0.38;
    sil = sd > 0.0 ? 1.0 - smoothstep(wo - 0.5 * uPx, wo + 0.5 * uPx, sd) : 1.0 - smoothstep(wi - 0.5 * uPx, wi + 0.5 * uPx, -sd);
    sil *= min(1.0, w / (0.9 * uPx));
  }
  // the paint is laid a hair off the line, as a colourist's wash never quite sits in the ink
  vec2 mis = vec2(0.8, -0.6) * uPx;
  vec4 paint = texture2D(tPaint, (q + mis) / uRes);
  vec3 col = paint.rgb;
  // ---- the wash bleeds a little past the line (more on the side it slipped toward), drying to a faint tide line
  float bleed = 0.0;
  vec3 bcol = vec3(0.0);
  if (!inside && best < 1e3) {
    vec4 pc = texture2D(tPaint, (q + bdir * (best + 1.6 * uPx)) / uRes);
    float bw = (1.3 + 2.0 * vnoise(h * 0.11 + uSeed * 4.7)) * (0.7 + 0.45 * dot(-bdir, vec2(0.8, -0.6))) * uPx;
    float on = step(0.3, pc.a);
    bleed = ((1.0 - smoothstep(bw * 0.4, bw, best)) * 0.46 + (1.0 - smoothstep(0.0, 0.55 * uPx, abs(best - bw * 0.9))) * 0.14) * on;
    bcol = mix(pc.rgb, vec3(0.97, 0.9, 0.76), 0.2);
  }
  float lineIn = 0.0, hatch = 0.0, rim = 0.0;
  if (inside) {
    // ---- inner lines: depth breaks (on the near side), creases, colour boundaries
    float zc = VZ(q);
    float dl = 0.0, cr = 0.0, cb = 0.0;
    float r1 = 0.9 * uPx;
    for (int i = 0; i < 4; i++) {
      vec2 d = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(0.0, 1.0) : i == 2 ? vec2(0.7071, 0.7071) : vec2(0.7071, -0.7071);
      float za = VZ(q + d * r1), zb = VZ(q - d * r1);
      dl = max(dl, smoothstep(uDepthThr, uDepthThr * 1.8, zc - za));
      dl = max(dl, smoothstep(uDepthThr, uDepthThr * 1.8, zc - zb));
      vec3 na = N(q + d * 1.3 * uPx), nb = N(q - d * 1.3 * uPx);
      if (A(q + d * 1.3 * uPx) > 0.6 && A(q - d * 1.3 * uPx) > 0.6) cr = max(cr, 1.0 - dot(na, nb));
      vec3 ca = texture2D(tPaint, (q + d * r1) / uRes).rgb, cbb = texture2D(tPaint, (q - d * r1) / uRes).rgb;
      if (A(q + d * r1) > 0.6 && A(q - d * r1) > 0.6) cb = max(cb, length(ca - cbb));
    }
    float creaseL = smoothstep(0.32, 0.55, cr) * 0.7;
    float colL = smoothstep(0.3, 0.5, cb) * 0.55;
    lineIn = max(dl * 0.95, max(creaseL, colL)) * uInner;
    // broken here and there (tapering in and out), and lost in the brightest lights
    lineIn *= smoothstep(0.18, 0.5, vnoise(h * 0.19 + uSeed * 1.7));
    lineIn *= mix(1.0, 0.45, smoothstep(0.7, 0.92, luma(col)));
    // ---- hatching across the core shadow (where the form turns from the key), cross-hatched in its depth and in the
    // darkest tones
    float L = luma(col);
    float kf = texture2D(tGeo, q / uRes).b * 2.0 - 1.0;
    float core = max(1.0 - smoothstep(-0.16, 0.2, kf), (1.0 - smoothstep(0.16, 0.36, L)) * 0.8);
    float deep = max((1.0 - smoothstep(-0.55, -0.22, kf)) * 0.9, (1.0 - smoothstep(0.06, 0.2, L)) * 0.7);
    float s1 = strokes(h, vec2(0.5736, 0.8192), uHatch, 0.75, 0.0);
    float s2 = strokes(h, vec2(0.9397, -0.342), uHatch * 1.1, 0.65, 4.0);
    hatch = max(s1 * core, s2 * deep) * uHatchA;
    // ---- a lit-edge highlight just inside the silhouette, on the side the key light finds
    if (best < 1e3) rim = (1.0 - smoothstep(w * 0.38 + 0.4 * uPx, w * 0.38 + 1.6 * uPx, -sd)) * smoothstep(0.1, 0.7, -side) * 0.5;
    // ---- paper grain on the paint (fine tooth plus long fibres)
    float g = vnoise(h * 1.9 + uSeed) * 0.55 + vnoise(h * vec2(0.35, 1.4) + uSeed * 2.0) * 0.45;
    col *= 0.955 + 0.09 * g;
    col = mix(col, uRimC, rim);
  }
  // ---- compose: the plate, the contact shadow pool, the bleed, the paint, then the ink
  vec4 o = vec4(0.0);
  if (uPlate.w > 0.5) {
    // the piece's own plate: a deckled paper disc lit from the upper left and darker toward its rim, a soft shadow
    // under it, a bold broken inked ring with a hairline inside it, and a hatched shade crescent on the lower right
    vec2 d = p - uPlate.xy;
    float rr = length(d);
    vec2 dn = d / uPlate.z, du = rr > 0.0 ? d / rr : vec2(1.0, 0.0);
    float R = uPlate.z * (1.0 + 0.016 * (vnoise(du * 2.2 + uSeed) - 0.5) + 0.01 * (vnoise(du * 26.0 + uSeed * 3.0) - 0.5));
    float rs = length(d - vec2(1.4, -1.9) * uPx);
    o = vec4(uInk, (1.0 - smoothstep(R - 1.0 * uPx, R + 3.4 * uPx, rs)) * 0.26);
    vec3 paper = mix(vec3(0.88, 0.79, 0.62), vec3(0.97, 0.92, 0.79), clamp(0.55 + dot(dn, vec2(-0.45, 0.55)) * 0.6, 0.0, 1.0));
    paper *= 1.0 - 0.14 * smoothstep(0.5, 1.0, rr / R);
    paper *= 0.955 + 0.07 * (vnoise(h * 1.7 + uSeed) * 0.6 + vnoise(h * vec2(0.3, 1.6) + uSeed * 3.0) * 0.4);
    float cres = smoothstep(0.0, 0.7, dot(dn, vec2(0.62, -0.78))) * smoothstep(0.55, 0.97, rr / R);
    float hp = strokes(h, vec2(0.7071, 0.7071), 2.7, 0.6, 9.0) * cres * 0.5;
    float wr = mix(0.55, 1.4, 0.5 + 0.5 * dot(du, vec2(0.6, -0.8))) * uPx;
    float ring = 1.0 - smoothstep(wr * 0.5, wr * 0.5 + 0.7 * uPx, abs(rr - (R - 1.7 * uPx)));
    ring *= 0.5 + 0.5 * smoothstep(0.3, 0.52, vnoise(du * 5.0 + uSeed * 1.9));
    float hair = (1.0 - smoothstep(0.25 * uPx, 0.75 * uPx, abs(rr - (R - 4.8 * uPx)))) * 0.5;
    hair *= smoothstep(0.34, 0.58, vnoise(du * 3.0 + uSeed * 0.7 + 7.0));
    vec3 pc = mix(paper, uInk, clamp(max(ring, max(hair, hp)), 0.0, 1.0) * 0.86);
    o = over(vec4(pc, 1.0 - smoothstep(R - 0.9 * uPx, R, rr)), o);
  }
  float e = length((p - uPool.xy) / uPool.zw);
  float pool = (1.0 - smoothstep(0.45, 1.0, e)) * 0.26 + (1.0 - smoothstep(0.0, 0.5, e)) * 0.16;
  float ph = abs(fract(dot(h, vec2(0.17, 0.985)) / 2.4 + 0.2 * vnoise(h * 0.3)) - 0.5) * 2.0;
  pool += (1.0 - smoothstep(0.5, 0.85, e)) * (1.0 - smoothstep(0.55, 0.8, 1.0 - ph)) * 0.22 * smoothstep(0.3, 0.5, vnoise(h * vec2(0.05, 0.6) + uSeed)) * uPoolH;
  o = over(vec4(uInk * 1.4, pool), o);
  o = over(vec4(bcol, bleed), o);
  float pa = smoothstep(0.2, 0.44, paint.a);
  o = over(vec4(col, pa), o);
  float grain = 0.86 + 0.14 * vnoise(h * 2.3 + uSeed * 5.0);
  float ink = max(sil * (0.94 + 0.06 * grain), max(lineIn, hatch * pa) * grain);
  vec3 inkC = mix(uInk, uInk * 0.6 + col * 0.25, (1.0 - sil) * 0.35);
  o = over(vec4(inkC, clamp(ink, 0.0, 1.0)), o);
  gl_FragColor = o;
}`;

// a limited, harmonious palette: desert earths, bone and linen, brass and gilt, iron, lapis,
// turquoise and jade, oxblood and vermilion, a dusk violet for the shade
const PALETTE = [
  0x2a1810, 0x4a2c1c, 0x7a4426, 0xa86a34, 0xd09a4c, 0xecc884, 0xf4e4c0, 0xfff4e2,
  0x6a1c14, 0xb03a26, 0xd8765a, 0x1c2a58, 0x34549e, 0x6a8ac8, 0x2a7a78, 0x5ab4a4,
  0x1e4a36, 0x4a8a58, 0x8a8a44, 0x33323a, 0x67646a, 0xaaa69e, 0x6c4c22, 0x4a3452,
].map((h) => new THREE.Color().setHex(h, THREE.LinearSRGBColorSpace));

// ------------------------------------------------------------------ the catalogue
export interface ArtSubject {
  obj: THREE.Object3D;
  /** turn about y (rad), tilt toward the camera (x), roll (z) applied to the object */
  yaw?: number;
  tilt?: number;
  roll?: number;
  /** camera pitch above the horizon (rad) */
  pitch?: number;
  /** fraction of the frame the piece may fill */
  fill?: number;
  /** no contact shadow (gems, coins shown flat on) */
  noPool?: boolean;
  /** set on its own inked paper plate */
  plate?: boolean;
  /** a long thin piece is rolled to a diagonal hero pose */
  diag?: boolean;
  /** on the pixel grid: a one-pixel ink contour round the silhouette and a tighter palette, so a glyph only a
   *  couple of dozen pixels across reads crisp (the HUD's status wells) */
  ink?: boolean;
  dispose?: () => void;
}

let mat: VoxelMaterial | null = null;
let env: THREE.WebGLRenderTarget | null = null;
function voxelMat(renderer: THREE.WebGLRenderer) {
  if (!mat) {
    mat = makeVoxelMaterial({ fog: false });
    mat.envMapIntensity = 0.9;
  }
  if (!env) {
    env = studioEnv(renderer);
    mat.envMap = env.texture;
    mat.needsUpdate = true;
  }
  return mat;
}

/** a warm studio for metal to reflect (soft key up-left, warm floor bounce, cool rim) */
function studioEnv(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const pos = geo.getAttribute('position');
  const col: number[] = [];
  const c = new THREE.Color(), top = new THREE.Color(0x6a5a50), mid = new THREE.Color(0x2a1c16), low = new THREE.Color(0x8a5a30);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    if (y > 0) c.copy(mid).lerp(top, y);
    else c.copy(mid).lerp(low, Math.min(1, -y * 1.6));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mats: THREE.Material[] = [new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })];
  s.add(new THREE.Mesh(geo, mats[0]));
  const panel = (w: number, h: number, colr: number, k: number, p: [number, number, number]) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(colr).multiplyScalar(k), side: THREE.DoubleSide });
    mats.push(m);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    pl.position.set(...p);
    pl.lookAt(0, 0, 0);
    s.add(pl);
  };
  panel(7, 5, 0xfff0d8, 3.2, [-5, 5.5, 5]);
  panel(3, 6, 0xbfd8ff, 1.6, [6.5, 2, -3]);
  panel(9, 2, 0xffc070, 1.4, [0, -6, 4]);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.03);
  pm.dispose();
  geo.dispose();
  for (const m of mats) m.dispose();
  return rt;
}

function staticSubject(sm: { model: VoxelModel; voxelSize: number }, m: THREE.Material, o: Partial<ArtSubject> = {}): ArtSubject {
  const geo = buildVoxelGeometry(sm.model, { voxelSize: sm.voxelSize, pivot: 'center' });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, m));
  return { obj: g, dispose: () => geo.dispose(), ...o };
}
function rigSubject(spec: RigSpec, m: VoxelMaterial, o: Partial<ArtSubject> = {}): ArtSubject {
  const inst = new RigInstance(buildRigGeo(spec, spec.name + ':itemart'), { material: m, castShadow: false });
  const g = new THREE.Group();
  g.add(inst.root);
  return { obj: g, ...o };
}

/**
 * A gear piece as the item itself: its parts without the showcase prop (board mods are drawn as the mods, not on a
 * board), with the separate clusters (a pair of pauldrons, spurs and their straps, a stray stinger) slid in toward the
 * biggest until they nearly touch, so a set reads as one compact object instead of scattered bits. Hand gear is
 * sculpted around the bones of a hand (alone, its rings, tape and stinger would float apart), so the main piece is
 * fitted to the bony gun hand and shown worn on it.
 */
function gearSubject(id: GearId, m: THREE.Material): ArtSubject {
  let parts = gearDisplayParts(id).filter((d) => !d.prop && d.model.map.size);
  const ref = referenceParts();
  const hand = GEAR[id]?.slot === 'hands' ? ref.fore_r : undefined;
  if (hand) {
    const fit = { ...DEFAULT_FIT, parts: { ...ref, fore_l: hand } };
    const pcs = gearPieces(id, fit).filter((p) => p.joint !== 'jet');
    const main = gearDisplayParts(id, fit).filter((d, i) => pcs[i]?.skin === 'fore_l' && d.model.map.size);
    if (main.length) parts = main;
  }
  if (!parts.length) return { obj: buildGearDisplay(id, m, gearGlassMaterial(true), 0.5), yaw: 0.6, tilt: 0.05, plate: true };
  const g = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const pcs = parts.map((d) => {
    const geo = buildVoxelGeometry(d.model, { voxelSize: d.voxelSize, pivot: d.pivot });
    geos.push(geo);
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, d.glass ? gearGlassMaterial(true) : m);
    mesh.position.set(d.pos[0], d.pos[1], d.pos[2]);
    if (d.glass) mesh.renderOrder = 2;
    g.add(mesh);
    return { mesh, box: geo.boundingBox!.clone().translate(mesh.position) };
  });
  const on = hand && parts.find((d) => d.pivot.every((v, i) => Math.abs(v - hand.pivot[i]) < 1e-6));
  if (hand && on) {
    const geo = buildVoxelGeometry(hand.model, { voxelSize: hand.vs, pivot: hand.pivot });
    geos.push(geo);
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(on.pos[0], on.pos[1], on.pos[2]);
    g.add(mesh);
    pcs.push({ mesh, box: geo.boundingBox!.clone().translate(mesh.position) });
  }
  compact(pcs, GEAR_VS);
  return { obj: g, yaw: 0.6, tilt: 0.05, plate: true, diag: true, dispose: () => geos.forEach((x) => x.dispose()) };
}

function compact(pcs: { mesh: THREE.Mesh; box: THREE.Box3 }[], vs: number) {
  const n = pcs.length;
  const root = pcs.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (pcs[i].box.clone().expandByScalar(vs * 1.5).intersectsBox(pcs[j].box)) root[find(i)] = find(j);
  const by = new Map<number, { box: THREE.Box3; ids: number[] }>();
  pcs.forEach((pc, i) => {
    const c = by.get(find(i));
    if (c) {
      c.box.union(pc.box);
      c.ids.push(i);
    } else by.set(find(i), { box: pc.box.clone(), ids: [i] });
  });
  const vol = (b: THREE.Box3) => b.getSize(_v).x * _v.y * _v.z;
  const cl = [...by.values()].sort((a, b) => vol(b.box) - vol(a.box));
  if (cl.length < 2) return;
  const A = cl[0].box.getCenter(new THREE.Vector3());
  const placed = [cl[0].box.clone().expandByScalar(vs * 2)];
  for (const c of cl.slice(1)) {
    const to = c.box.getCenter(new THREE.Vector3()).sub(A);
    const L = to.length();
    if (L < 1e-6) continue;
    to.divideScalar(L);
    // slide in toward the biggest cluster, stopping at the closest spot still clear of everything placed
    let at = L;
    for (let d = L - vs; d >= 0; d -= vs) {
      const b = c.box.clone().translate(to.clone().multiplyScalar(d - L));
      if (placed.some((pb) => pb.intersectsBox(b))) break;
      at = d;
    }
    const delta = to.multiplyScalar(at - L);
    c.box.translate(delta);
    placed.push(c.box.clone().expandByScalar(vs * 2));
    for (const k of c.ids) pcs[k].mesh.position.add(delta);
  }
}

/** per-item poses for the hero shot (radians) */
const ITEM_POSE: Partial<Record<string, Partial<ArtSubject>>> = {
  item_dagger: { yaw: 0.3, roll: -0.75, tilt: 0.25 },
  item_dynamite: { yaw: 0.5, roll: 0.25 },
  item_star: { yaw: 0.35, tilt: 0.15 },
  item_charm: { yaw: 0.25 },
  item_bandage: { yaw: 0.7 },
  item_linen: { yaw: 0.7 },
};

/** subjects other modules know how to stage (a kind prefix → a builder for the rest of the key) */
const KINDS = new Map<string, (id: string, m: VoxelMaterial) => ArtSubject | null>();
/**
 * Teach the illustrator a new kind of key ('soul:foe:husk' → kind 'soul', id 'foe:husk'): the builder
 * stages the piece with the illustrator's own material (lit for metal) and the plate does the rest.
 */
export function registerArtKind(kind: string, build: (id: string, m: VoxelMaterial) => ArtSubject | null) {
  KINDS.set(kind, build);
}

/** build what a key shows (null: nothing to draw) */
function subject(key: string, renderer: THREE.WebGLRenderer): ArtSubject | null {
  const m = voxelMat(renderer);
  const cut = key.indexOf(':');
  const custom = cut > 0 ? KINDS.get(key.slice(0, cut)) : undefined;
  if (custom) return custom(key.slice(cut + 1), m);
  const [kind, id] = key.split(':') as [string, string];
  if (kind === 'item') {
    const def = ITEMS[id as ItemId];
    const c = def ? consumable(def.model) : null;
    return c ? staticSubject(c, m, { yaw: 0.55, plate: true, ...ITEM_POSE[def.model] }) : null;
  }
  if (kind === 'gear') return gearSubject(id as GearId, m);
  if (kind === 'gun') {
    const spec = buildWeaponRig(id as GunId, undefined, { lod: 'hd' });
    return spec ? rigSubject(spec, m, { yaw: -Math.PI / 2 + 0.42, pitch: 0.32, fill: 0.92 }) : null;
  }
  if (kind === 'gem') {
    const g = levelGem(parseInt(id, 16), true);
    return staticSubject(g, m, { yaw: 0.35, pitch: 0.3, noPool: true });
  }
  if (kind === 'model' || kind === 'bare') {
    // ('bare:<key>' is the same picture without its paper plate, for a piece set on a token of its own)
    const plate = kind === 'model';
    const e = modelEntry(id)?.() as unknown as Record<string, unknown> | undefined;
    if (!e) return null;
    if (Array.isArray(e.parts)) return rigSubject(e as unknown as RigSpec, m, { yaw: 0.55, plate });
    const sm = (e.model ? e : e.base ? { model: e.base, voxelSize: e.voxelSize } : null) as { model: VoxelModel; voxelSize: number } | null;
    const coin = id === 'gold_coin';
    return sm ? staticSubject(sm, m, { yaw: coin ? 0.45 : 0.55, noPool: coin || !plate, plate: plate && !coin }) : null;
  }
  return null;
}

/** the art key for a consumable */
export const itemKey = (id: ItemId) => 'item:' + id;
/** the art key for a shop ware (its id, and the registry model it is set out as) */
export function wareKey(id: string, model?: string) {
  if (id in ITEMS) return itemKey(id as ItemId);
  if (id.startsWith('gear_')) return 'gear:' + id.slice(5);
  return model ? 'model:' + model : null;
}

// ------------------------------------------------------------------ the studio
const TIERS = [48, 80, 128, 176];
const _box = new THREE.Box3();
const _v = new THREE.Vector3();

class Studio {
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(22, 1, 0.01, 100);
  private key = new THREE.DirectionalLight(0xfff0d8, 3.1);
  private rim = new THREE.DirectionalLight(0xffc888, 2.3);
  private back = new THREE.DirectionalLight(0x9fc0ff, 0.8);
  private hemi = new THREE.HemisphereLight(0xd8e4ff, 0x80603c, 1.0);
  private quad: FullScreenQuad;
  private geoMat: THREE.ShaderMaterial;
  private paintMat: THREE.ShaderMaterial;
  private inkMat: THREE.ShaderMaterial;
  private rts: { scene: THREE.WebGLRenderTarget; geo: THREE.WebGLRenderTarget; paint: THREE.WebGLRenderTarget; out: THREE.WebGLRenderTarget } | null = null;
  private size = 0;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.key.position.set(-0.78, 0.68, 0.42);
    this.rim.position.set(0.8, 0.5, -0.75);
    this.back.position.set(0.3, -0.2, -1);
    this.scene.add(this.key, this.rim, this.back, this.hemi);
    const U = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
    this.geoMat = new THREE.ShaderMaterial({ uniforms: U({ tDepth: null, uRes: new THREE.Vector2(), uTan: new THREE.Vector2(), uNear: 0.01, uFar: 100, uRN: 6, uJump: 0.05, uKey: new THREE.Vector3() }), vertexShader: QUAD_VS, fragmentShader: GEO_FS, depthTest: false, depthWrite: false });
    this.paintMat = new THREE.ShaderMaterial({
      uniforms: U({ tColor: null, tGeo: null, uRes: new THREE.Vector2(), uExpo: 1.25, uPalK: 0.3, uKR: 4, uRB: 0, uBands: 5, uShade: new THREE.Vector3(0.8, 0.8, 0.98), uLightT: new THREE.Vector3(1.07, 1.01, 0.9), uPal: PALETTE.map((c) => new THREE.Vector3(Math.pow(c.r, 1 / 2.2), Math.pow(c.g, 1 / 2.2), Math.pow(c.b, 1 / 2.2))) }),
      vertexShader: QUAD_VS,
      fragmentShader: PAINT_FS,
      depthTest: false,
      depthWrite: false,
    });
    this.inkMat = new THREE.ShaderMaterial({
      uniforms: U({ tPaint: null, tGeo: null, tDepth: null, uRes: new THREE.Vector2(), uLight2: new THREE.Vector2(-0.6, 0.8), uPx: 2, uNear: 0.01, uFar: 100, uThin: 0.9, uThick: 2.4, uDepthThr: 0.02, uSeed: 0, uHatch: 3.2, uHatchA: 0.8, uInner: 1, uPoolH: 1, uInk: new THREE.Vector3(((PAL.ink >> 16) & 255) / 255, ((PAL.ink >> 8) & 255) / 255, (PAL.ink & 255) / 255), uRimC: new THREE.Vector3(1.0, 0.95, 0.82), uPool: new THREE.Vector4(), uPlate: new THREE.Vector4() }),
      vertexShader: QUAD_VS,
      fragmentShader: INK_FS,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.geoMat);
  }

  private ensure(W: number) {
    if (this.rts && this.size === W) return this.rts;
    this.disposeTargets();
    const scene = new THREE.WebGLRenderTarget(W, W, { type: THREE.HalfFloatType, samples: 4 });
    scene.depthTexture = new THREE.DepthTexture(W, W);
    scene.depthTexture.type = THREE.UnsignedIntType;
    const lin = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.rts = {
      scene,
      geo: new THREE.WebGLRenderTarget(W, W, { ...lin, type: THREE.HalfFloatType }),
      paint: new THREE.WebGLRenderTarget(W, W, { ...lin, type: THREE.HalfFloatType }),
      out: new THREE.WebGLRenderTarget(W, W, { depthBuffer: false }),
    };
    this.size = W;
    return this.rts;
  }

  /** draw a subject as a px × px illustration (`pool`: the contact shadow's hatching, off for the pixel grid) */
  draw(sub: ArtSubject, px: number, seed: number, poolHatch = 1): HTMLCanvasElement {
    const ss = px <= 64 ? 3 : 2;
    const W = px * ss;
    const rt = this.ensure(W);
    const r = this.renderer;
    const obj = sub.obj;
    const holder = new THREE.Group();
    holder.add(obj);
    obj.rotation.set(sub.tilt ?? 0, sub.yaw ?? 0.55, sub.roll ?? 0, 'YXZ');
    this.scene.add(holder);
    holder.updateMatrixWorld(true);
    // frame what is visible on its own vertices (not a box around it): centre it, then zoom so it fills the frame
    // (room left for the ink and the shadow pool)
    let pts = verts(obj);
    boxOf(pts, _box);
    const center = _box.getCenter(new THREE.Vector3());
    const radius = Math.max(1e-3, _box.getSize(new THREE.Vector3()).length() / 2);
    const pitch = sub.pitch ?? 0.36;
    const cam = this.cam;
    const D = radius / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) + radius;
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const look = center.clone();
    cam.zoom = 1;
    cam.near = Math.max(0.001, D - radius * 1.6);
    cam.far = D + radius * 1.6;
    const aim = () => {
      cam.position.copy(look).addScaledVector(dir, D);
      cam.lookAt(look);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
    };
    const ext = () => {
      aim();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < pts.length; i += 3) {
        _v.set(pts[i], pts[i + 1], pts[i + 2]).project(cam);
        x0 = Math.min(x0, _v.x);
        x1 = Math.max(x1, _v.x);
        y0 = Math.min(y0, _v.y);
        y1 = Math.max(y1, _v.y);
      }
      return { x0, x1, y0, y1 };
    };
    // a long thin piece (a hook, a rail, a cigarette) is rolled about the lens axis so it lies on a rising diagonal
    if (sub.diag) {
      aim();
      let mx = 0, my = 0, n = 0;
      const xy: number[] = [];
      for (let i = 0; i < pts.length; i += 3) {
        _v.set(pts[i], pts[i + 1], pts[i + 2]).project(cam);
        xy.push(_v.x, _v.y);
        mx += _v.x;
        my += _v.y;
        n++;
      }
      mx /= n;
      my /= n;
      let cxx = 0, cyy = 0, cxy = 0;
      for (let i = 0; i < xy.length; i += 2) {
        const dx = xy[i] - mx, dy = xy[i + 1] - my;
        cxx += dx * dx;
        cyy += dy * dy;
        cxy += dx * dy;
      }
      const tr = cxx + cyy, det = cxx * cyy - cxy * cxy, disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
      const l1 = tr / 2 + disc, l2 = Math.max(1e-9, tr / 2 - disc);
      if (Math.sqrt(l1 / l2) > 2.3) {
        const th = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
        let d = 0.72 - th;
        while (d > Math.PI / 2) d -= Math.PI;
        while (d < -Math.PI / 2) d += Math.PI;
        const qr = new THREE.Quaternion().setFromAxisAngle(dir, d);
        holder.quaternion.copy(qr);
        holder.position.copy(center).sub(center.clone().applyQuaternion(qr));
        holder.updateMatrixWorld(true);
        pts = verts(obj);
        boxOf(pts, _box);
      }
    }
    const right = new THREE.Vector3(), up = new THREE.Vector3();
    const halfH = () => D * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom;
    for (let it = 0; it < 2; it++) {
      const e = ext();
      right.setFromMatrixColumn(cam.matrixWorld, 0);
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      look.addScaledVector(right, ((e.x0 + e.x1) / 2) * halfH()).addScaledVector(up, ((e.y0 + e.y1) / 2) * halfH());
    }
    const fill = sub.fill ?? (sub.noPool ? 0.86 : 0.84);
    const e0 = ext();
    cam.zoom = Math.min((2 * fill) / Math.max(1e-3, e0.x1 - e0.x0), (2 * (fill - (sub.noPool ? 0 : 0.06))) / Math.max(1e-3, e0.y1 - e0.y0));
    cam.updateProjectionMatrix();
    // lift the piece a little so its shadow pool has room below
    if (!sub.noPool) {
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      look.addScaledVector(up, -0.06 * halfH());
      cam.position.copy(look).addScaledVector(dir, D);
      cam.lookAt(look);
      cam.updateMatrixWorld(true);
    }
    const corners: THREE.Vector3[] = [];
    for (let i = 0; i < 8; i++) corners.push(new THREE.Vector3(i & 1 ? _box.max.x : _box.min.x, i & 2 ? _box.max.y : _box.min.y, i & 4 ? _box.max.z : _box.min.z));
    // the contact shadow pool: the bottom face of the box as seen, pushed away from the key light
    const bot = corners.filter((c) => c.y === _box.min.y).map((c) => c.clone().project(cam));
    const bx0 = Math.min(...bot.map((b) => b.x)), bx1 = Math.max(...bot.map((b) => b.x));
    const by0 = Math.min(...bot.map((b) => b.y)), by1 = Math.max(...bot.map((b) => b.y));
    const pool = new THREE.Vector4(
      (((bx0 + bx1) / 2) * 0.5 + 0.5 + 0.035) * W,
      (((by0 + by1) / 2) * 0.5 + 0.5 - 0.012) * W,
      Math.max(0.16, ((bx1 - bx0) / 2) * 0.5 * 1.08) * W,
      Math.max(0.035, ((by1 - by0) / 2) * 0.5 * 1.1) * W
    );
    // how big one voxel shows: the paint, the normals and the contour smooth over about that much
    let vox = 0, most = 0;
    obj.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      const ud = m.isMesh ? m.geometry?.userData : null;
      if (!ud?.voxelSize) return;
      const n = ud.voxelCount ?? 1;
      if (n > most) {
        most = n;
        vox = ud.voxelSize * m.matrixWorld.getMaxScaleOnAxis();
      }
    });
    const voxPx = (vox * W) / (2 * D * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom) / ss;
    // the key light as seen from the lens
    const keyV = this.key.position.clone().normalize().transformDirection(cam.matrixWorldInverse);
    const tanY = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom;

    const prevTarget = r.getRenderTarget();
    const prevTone = r.toneMapping, prevExp = r.toneMappingExposure;
    const prevAuto = r.autoClear;
    const prevClear = r.getClearColor(new THREE.Color()), prevAlpha = r.getClearAlpha();
    const prevShadow = r.shadowMap.enabled;
    r.autoClear = true;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = false;
    r.setClearColor(0x000000, 0);
    try {
      r.setRenderTarget(rt.scene);
      r.clear(true, true, true);
      r.render(this.scene, cam);
      const g = this.geoMat.uniforms;
      g.tDepth.value = rt.scene.depthTexture;
      g.uRes.value.set(W, W);
      g.uTan.value.set(tanY, tanY);
      g.uNear.value = cam.near;
      g.uFar.value = cam.far;
      g.uRN.value = Math.min(9, Math.max(3.4, voxPx * 1.5)) * ss;
      g.uJump.value = radius * 0.06;
      g.uKey.value.copy(keyV);
      this.quad.material = this.geoMat;
      r.setRenderTarget(rt.geo);
      this.quad.render(r);
      const p = this.paintMat.uniforms;
      p.tColor.value = rt.scene.texture;
      p.tGeo.value = rt.geo.texture;
      p.uRes.value.set(W, W);
      p.uKR.value = Math.min(3.6, Math.max(1.35, voxPx * 0.6)) * ss;
      p.uRB.value = Math.min(3.2, voxPx * 0.55) * ss;
      p.uBands.value = 5;
      this.quad.material = this.paintMat;
      r.setRenderTarget(rt.paint);
      this.quad.render(r);
      const k = this.inkMat.uniforms;
      k.tPaint.value = rt.paint.texture;
      k.tGeo.value = rt.geo.texture;
      k.tDepth.value = rt.scene.depthTexture;
      k.uRes.value.set(W, W);
      k.uLight2.value.set(keyV.x, keyV.y).normalize();
      k.uPx.value = ss;
      k.uNear.value = cam.near;
      k.uFar.value = cam.far;
      // a confident contour (about 2-3 px at 128), bold enough to carry the small pictures
      k.uThin.value = px <= 64 ? 0.95 : px <= 96 ? 1.05 : 1.2;
      k.uThick.value = px <= 64 ? 2.1 : px <= 96 ? 2.6 : px <= 140 ? 3.0 : 3.3;
      k.uHatch.value = px <= 64 ? 2.6 : px <= 96 ? 2.9 : 3.2;
      k.uHatchA.value = px <= 64 ? 0.5 : px <= 96 ? 0.74 : 0.9;
      k.uInner.value = px <= 64 ? 0.75 : 1;
      k.uDepthThr.value = radius * 0.05;
      k.uPoolH.value = poolHatch;
      k.uSeed.value = seed;
      k.uPool.value.copy(sub.noPool ? new THREE.Vector4(-1e4, -1e4, 1, 1) : pool);
      k.uPlate.value.set(W * 0.5, W * 0.49, W * 0.47, sub.plate ? 1 : 0);
      this.quad.material = this.inkMat;
      r.setRenderTarget(rt.out);
      this.quad.render(r);
      const buf = new Uint8Array(W * W * 4);
      r.readRenderTargetPixels(rt.out, 0, 0, W, W, buf);
      return downsample(buf, W, ss);
    } finally {
      r.setRenderTarget(prevTarget);
      r.toneMapping = prevTone;
      r.toneMappingExposure = prevExp;
      r.autoClear = prevAuto;
      r.shadowMap.enabled = prevShadow;
      r.setClearColor(prevClear, prevAlpha);
      holder.remove(obj);
      this.scene.remove(holder);
    }
  }

  private disposeTargets() {
    if (!this.rts) return;
    this.rts.scene.depthTexture?.dispose();
    for (const t of Object.values(this.rts)) t.dispose();
    this.rts = null;
  }
}

/** the world positions of the visible meshes' vertices (thinned to a few tens of thousands) */
function verts(obj: THREE.Object3D) {
  obj.updateMatrixWorld(true);
  const out: number[] = [];
  obj.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    const pos = m.isMesh ? (m.geometry?.getAttribute('position') as THREE.BufferAttribute | undefined) : undefined;
    if (!pos) return;
    const step = Math.max(1, Math.ceil(pos.count / 12000));
    for (let i = 0; i < pos.count; i += step) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      out.push(_v.x, _v.y, _v.z);
    }
  });
  if (!out.length) out.push(0, 0, 0);
  return out;
}
function boxOf(pts: number[], b: THREE.Box3) {
  b.makeEmpty();
  for (let i = 0; i < pts.length; i += 3) b.expandByPoint(_v.set(pts[i], pts[i + 1], pts[i + 2]));
  return b;
}

/** premultiplied box filter ss → 1, flipped upright */
// ------------------------------------------------------------------ the pixel grid
/** device px per picture pixel: about 2 screen px */
/** device px per picture pixel on the UI pixel grid (about 2 screen px) */
export const pixelK = () => 2 * Math.min(2, Math.max(1, window.devicePixelRatio || 1));
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** sRGB (0..255) to OKLab, into o[j..j+2] */
function oklab(r: number, g: number, b: number, o: Float32Array, j: number) {
  r = lin(r);
  g = lin(g);
  b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  o[j] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  o[j + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  o[j + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}
/**
 * A picture drawn at 2G laid on a G x G pixel grid, in `dst` (RGBA):
 * - the ink: a pixel is ink when half of it is under a stroke, solid and in the stroke's colour, so contours
 *   stay unbroken and stepped;
 * - the solid parts snap to the picture's own small palette (24-32 colours, k-means in OKLab), with a light
 *   ordered dither only inside broad, smooth shade, never on ink, edges or detail;
 * - the contact shadow: one flat ink tone in a few clean alpha steps (no dither).
 */
function pixelArt(src: Uint8ClampedArray, G: number, dst: Uint8ClampedArray, o: { ink?: boolean } = {}) {
  const W = G * 2, N = G * G;
  const INK = 52; // luma of a pixel the ink owns
  const lab = new Float32Array(N * 3);
  const solid = new Uint8Array(N);
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      let r = 0, g = 0, b = 0, a = 0, ir = 0, ig = 0, ib = 0, ni = 0;
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) {
          const q = ((y * 2 + j) * W + x * 2 + i) * 4, al = src[q + 3];
          r += src[q] * al;
          g += src[q + 1] * al;
          b += src[q + 2] * al;
          a += al;
          if (al > 150 && 0.3 * src[q] + 0.59 * src[q + 1] + 0.11 * src[q + 2] < INK) {
            ir += src[q];
            ig += src[q + 1];
            ib += src[q + 2];
            ni++;
          }
        }
      const o = (y * G + x) * 4;
      if (ni >= 2) {
        dst[o] = ir / ni;
        dst[o + 1] = ig / ni;
        dst[o + 2] = ib / ni;
        dst[o + 3] = 255;
      } else if (a / 4 >= 128) {
        dst[o] = r / a;
        dst[o + 1] = g / a;
        dst[o + 2] = b / a;
        dst[o + 3] = 255;
      } else {
        // the shadow: flat ink, its strength in steps
        const st = Math.round(a / 4 / 255 / 0.11);
        dst[o] = 34;
        dst[o + 1] = 20;
        dst[o + 2] = 12;
        dst[o + 3] = st > 0 ? Math.round(Math.min(3, st) * 0.11 * 255) : 0;
        continue;
      }
      solid[y * G + x] = 1;
      oklab(dst[o], dst[o + 1], dst[o + 2], lab, (y * G + x) * 3);
    }
  // the palette: maximin seeds (the darkest first, then whatever is furthest from the rest), then k-means
  const idx: number[] = [];
  for (let p = 0; p < N; p++) if (solid[p]) idx.push(p);
  if (!idx.length) return;
  const K = Math.min(idx.length, o.ink ? 12 : G <= 48 ? 24 : 32);
  const C = new Float32Array(K * 3);
  const near = new Float32Array(idx.length).fill(1e9);
  let first = idx[0];
  for (const p of idx) if (lab[p * 3] < lab[first * 3]) first = p;
  C.set(lab.subarray(first * 3, first * 3 + 3), 0);
  const d2 = (p: number, k: number) => {
    const u = lab[p * 3] - C[k * 3], v = lab[p * 3 + 1] - C[k * 3 + 1], w = lab[p * 3 + 2] - C[k * 3 + 2];
    return u * u + v * v + w * w;
  };
  for (let k = 1; k < K; k++) {
    let far = 0, fp = idx[0];
    for (let n = 0; n < idx.length; n++) {
      const d = Math.min(near[n], d2(idx[n], k - 1));
      near[n] = d;
      if (d > far) (far = d), (fp = idx[n]);
    }
    C.set(lab.subarray(fp * 3, fp * 3 + 3), k * 3);
  }
  const rgb = new Float32Array(K * 3);
  for (let it = 0; it < 7; it++) {
    const sum = new Float32Array(K * 3), cnt = new Uint32Array(K);
    rgb.fill(0);
    for (const p of idx) {
      let best = 0, bd = 1e9;
      for (let k = 0; k < K; k++) {
        const d = d2(p, k);
        if (d < bd) (bd = d), (best = k);
      }
      cnt[best]++;
      for (let c = 0; c < 3; c++) {
        sum[best * 3 + c] += lab[p * 3 + c];
        rgb[best * 3 + c] += dst[p * 4 + c];
      }
    }
    for (let k = 0; k < K; k++)
      if (cnt[k])
        for (let c = 0; c < 3; c++) {
          C[k * 3 + c] = sum[k * 3 + c] / cnt[k];
          rgb[k * 3 + c] /= cnt[k];
        }
  }
  // each solid pixel to its colour; broad smooth shade between two neighbouring colours takes a light dither
  const out = new Uint8Array(N);
  for (const p of idx) {
    const x = p % G, y = (p / G) | 0;
    let a = 0, b = -1, da = 1e9, db = 1e9;
    for (let k = 0; k < K; k++) {
      const d = d2(p, k);
      if (d < da) (db = da), (b = a), (da = d), (a = k);
      else if (d < db) (db = d), (b = k);
    }
    let pick = a;
    const L = lab[p * 3];
    if (b >= 0 && L > 0.38 && x > 0 && y > 0 && x < G - 1 && y < G - 1) {
      // smooth: every neighbour solid and within a small step of lightness
      let lo = L, hi = L, ok = true;
      for (let j = -1; j <= 1 && ok; j++)
        for (let i = -1; i <= 1; i++) {
          const q = p + j * G + i;
          if (!solid[q]) {
            ok = false;
            break;
          }
          lo = Math.min(lo, lab[q * 3]);
          hi = Math.max(hi, lab[q * 3]);
        }
      if (ok && hi - lo < 0.06) {
        // where it sits between its two colours (0 on the nearest, 0.5 half way)
        const f = Math.sqrt(da) / Math.max(1e-6, Math.sqrt(da) + Math.sqrt(db));
        if (f > 0.5 + BAYER4[((y & 3) << 2) | (x & 3)] * 0.6) pick = b;
      }
    }
    out[p] = pick;
  }
  for (const p of idx) {
    const k = out[p];
    dst[p * 4] = rgb[k * 3];
    dst[p * 4 + 1] = rgb[k * 3 + 1];
    dst[p * 4 + 2] = rgb[k * 3 + 2];
  }
  if (!o.ink) return;
  // the contour: every open pixel touching the piece (4-neighbours) takes the ink, one grid pixel wide (STYLE.md)
  const ir = (PAL.ink >> 16) & 255, ig = (PAL.ink >> 8) & 255, ib = PAL.ink & 255;
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      const p = y * G + x;
      if (solid[p]) continue;
      if ((x > 0 && solid[p - 1]) || (x < G - 1 && solid[p + 1]) || (y > 0 && solid[p - G]) || (y < G - 1 && solid[p + G])) {
        dst[p * 4] = ir;
        dst[p * 4 + 1] = ig;
        dst[p * 4 + 2] = ib;
        dst[p * 4 + 3] = 255;
      }
    }
}

/**
 * A region of an already developed picture (a CardStudio photo, inked and graded) laid on the G x G UI pixel
 * grid the same way as the item art: resampled to 2G, then pixelArt keeps its ink, snaps its colours to a
 * small palette and dithers only broad shade. Used to crop a card's picture down to its motif for an icon.
 */
export function pixelize(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, G: number): HTMLCanvasElement {
  G = Math.max(6, Math.min(192, Math.round(G)));
  const W = G * 2;
  const big = document.createElement('canvas');
  big.width = big.height = W;
  const bc = big.getContext('2d', { willReadFrequently: true })!;
  bc.imageSmoothingEnabled = true;
  bc.imageSmoothingQuality = 'high';
  bc.drawImage(src, sx, sy, sw, sh, 0, 0, W, W);
  const out = document.createElement('canvas');
  out.width = out.height = G;
  const c = out.getContext('2d')!;
  const img = c.createImageData(G, G);
  pixelArt(bc.getImageData(0, 0, W, W).data, G, img.data);
  c.putImageData(img, 0, 0);
  return out;
}

function downsample(buf: Uint8Array, W: number, ss: number) {
  const w = W / ss;
  const cv = document.createElement('canvas');
  cv.width = cv.height = w;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(w, w);
  const n = ss * ss;
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      let rr = 0, gg = 0, bb = 0, aa = 0;
      for (let j = 0; j < ss; j++)
        for (let i = 0; i < ss; i++) {
          const k = ((W - 1 - (y * ss + j)) * W + (x * ss + i)) * 4;
          const a = buf[k + 3];
          rr += buf[k] * a;
          gg += buf[k + 1] * a;
          bb += buf[k + 2] * a;
          aa += a;
        }
      const o = (y * w + x) * 4;
      if (aa > 0) {
        img.data[o] = rr / aa;
        img.data[o + 1] = gg / aa;
        img.data[o + 2] = bb / aa;
      }
      img.data[o + 3] = aa / n;
    }
  c.putImageData(img, 0, 0);
  return cv;
}

// ------------------------------------------------------------------ the cache and the queue
const cache = new Map<string, HTMLCanvasElement | null>();
const queue = new Map<string, { key: string; px: number; seq: number; pixel?: boolean }>();
/** the pixel-grid versions (key#G) */
const pixels = new Map<string, HTMLCanvasElement | null>();
let studio: Studio | null = null;
let seq = 0;
let hooked = false;
const failed = new Set<string>();

function tierFor(px: number) {
  for (const t of TIERS) if (t >= px * 0.92) return t;
  return TIERS[TIERS.length - 1];
}
function seedOf(key: string) {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 9973;
  return h / 97;
}

function make(renderer: THREE.WebGLRenderer, key: string, tier: number) {
  const ck = key + '@' + tier;
  if (cache.has(ck)) return cache.get(ck)!;
  let out: HTMLCanvasElement | null = null;
  let sub: ArtSubject | null = null;
  try {
    studio ??= new Studio(renderer);
    sub = subject(key, renderer);
    if (sub) out = studio.draw(sub, tier, seedOf(key));
  } catch (e) {
    if (!failed.has(key)) console.warn('[item art] failed', key, e);
    failed.add(key);
  } finally {
    sub?.dispose?.();
  }
  cache.set(ck, out);
  return out;
}

/**
 * The illustration on the pixel grid, G x G: drawn whole at twice that (the same ink, hatching and detail as
 * the smooth picture), then laid on the grid by pixelArt.
 */
function makePixel(renderer: THREE.WebGLRenderer, key: string, G: number) {
  const ck = key + '#' + G;
  if (pixels.has(ck)) return pixels.get(ck)!;
  let out: HTMLCanvasElement | null = null;
  let sub: ArtSubject | null = null;
  try {
    studio ??= new Studio(renderer);
    sub = subject(key, renderer);
    if (sub) {
      const big = studio.draw(sub, G * 2, seedOf(key), 0);
      out = document.createElement('canvas');
      out.width = out.height = G;
      const c = out.getContext('2d')!;
      const img = c.createImageData(G, G);
      pixelArt(big.getContext('2d')!.getImageData(0, 0, G * 2, G * 2).data, G, img.data, { ink: sub.ink });
      c.putImageData(img, 0, 0);
    }
  } catch (e) {
    if (!failed.has(key)) console.warn('[item art] failed', key, e);
    failed.add(key);
  } finally {
    sub?.dispose?.();
  }
  pixels.set(ck, out);
  if (pixels.size > 600) pixels.delete(pixels.keys().next().value!);
  return out;
}

function engine(): { renderer: THREE.WebGLRenderer; onAfterUpdate: ((dt: number, rdt: number) => void)[] } | null {
  return ((window as unknown as { __engine?: unknown }).__engine as never) ?? null;
}

function pump() {
  const e = engine();
  if (!e || !queue.size) return;
  const t0 = performance.now();
  let n = 0;
  while (queue.size && (n === 0 || performance.now() - t0 < 4)) {
    let best: { key: string; px: number; seq: number; pixel?: boolean } | null = null;
    for (const j of queue.values()) if (!best || j.seq < best.seq) best = j;
    if (!best) break;
    if (best.pixel) {
      queue.delete(best.key + '#' + best.px);
      makePixel(e.renderer, best.key, best.px);
    } else {
      queue.delete(best.key + '@' + best.px);
      make(e.renderer, best.key, best.px);
    }
    n++;
  }
}

/** the best picture of `key` already made (largest tier first), or null */
function anyTier(key: string, prefer: number) {
  const hit = cache.get(key + '@' + prefer);
  if (hit) return hit;
  for (let i = TIERS.length - 1; i >= 0; i--) {
    const c = cache.get(key + '@' + TIERS[i]);
    if (c) return c;
  }
  return null;
}

export const ItemArt = {
  /**
   * The illustration of `key` for a box `px` device pixels wide: returns it if drawn, otherwise
   * queues it (drawn over the next frames) and hands back another size of it, or null.
   */
  get(key: string | null | undefined, px: number): HTMLCanvasElement | null {
    if (!key) return null;
    const tier = tierFor(px);
    const ck = key + '@' + tier;
    if (cache.has(ck)) return cache.get(ck) ?? anyTier(key, tier);
    if (!queue.has(ck)) queue.set(ck, { key, px: tier, seq: seq++ });
    const e = engine();
    if (e && !hooked) {
      hooked = true;
      e.onAfterUpdate.push(pump);
    }
    return anyTier(key, tier);
  },
  /** draw it now (a pause moment, a card being built); null if the key shows nothing */
  now(key: string | null | undefined, px: number, renderer?: THREE.WebGLRenderer): HTMLCanvasElement | null {
    if (!key) return null;
    const r = renderer ?? engine()?.renderer;
    if (!r) return null;
    const tier = tierFor(px);
    queue.delete(key + '@' + tier);
    return make(r, key, tier);
  },
  /**
   * The illustration on the UI pixel grid, `G` x `G` pixels (one per UI px): returns it if drawn,
   * otherwise queues it and hands back another size of it (or null).
   */
  pixel(key: string | null | undefined, G: number): HTMLCanvasElement | null {
    if (!key) return null;
    G = Math.max(6, Math.min(192, Math.round(G)));
    const ck = key + '#' + G;
    if (pixels.has(ck)) return pixels.get(ck)!;
    if (failed.has(key)) return null;
    if (!queue.has(ck)) queue.set(ck, { key, px: G, seq: seq++, pixel: true });
    const e = engine();
    if (e && !hooked) {
      hooked = true;
      e.onAfterUpdate.push(pump);
    }
    let near: HTMLCanvasElement | null = null, nd = 1e9;
    for (const [k2, v] of pixels) {
      if (!v || !k2.startsWith(key + '#')) continue;
      const d = Math.abs(v.width - G);
      if (d < nd) (nd = d), (near = v);
    }
    return near;
  },
  /** pictures still waiting */
  get pending() {
    return queue.size;
  },
};

/**
 * Draw an illustration fitted into a box (HUD / UI coordinates of `c`), smoothly filtered,
 * keeping its square aspect. `k`: device pixels per unit of `c` (for the size tier).
 * Returns false while the picture is not ready.
 */
export function drawArt(c: CanvasRenderingContext2D, key: string | null | undefined, x: number, y: number, w: number, h: number, k: number, alpha = 1) {
  const s = Math.min(w, h);
  // one picture pixel to about 2 screen px, crisp
  const P = pixelK();
  const G = Math.round((s * k) / P);
  const px = G >= 6 ? ItemArt.pixel(key, G) : null;
  const cv = px ?? ItemArt.get(key, s * k);
  if (!cv || alpha <= 0.01) return !!cv;
  const sm = c.imageSmoothingEnabled, q = c.imageSmoothingQuality, a = c.globalAlpha;
  c.imageSmoothingEnabled = !px;
  c.imageSmoothingQuality = 'high';
  c.globalAlpha = a * alpha;
  if (px) {
    // whole device pixels: every picture pixel the same size, on the screen's grid
    const S = px.width === G ? (G * P) / k : s;
    c.drawImage(px, Math.round((x + (w - S) / 2) * k) / k, Math.round((y + (h - S) / 2) * k) / k, S, S);
  } else c.drawImage(cv, x + (w - s) / 2, y + (h - s) / 2, s, s);
  c.globalAlpha = a;
  c.imageSmoothingEnabled = sm;
  c.imageSmoothingQuality = q;
  return true;
}

if (typeof window !== 'undefined') (window as unknown as { __itemArt?: unknown }).__itemArt = ItemArt; // dev handle: __itemArt.now('item:whiskey', 176)
