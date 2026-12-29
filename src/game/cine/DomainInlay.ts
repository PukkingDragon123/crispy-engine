// The inlay of Serket's floor: her scorpion holding the sun, two octagonal bands (a row of gilt lozenge
// studs, a frieze of hieroglyphs), twelve spokes. Laid into the slate at the world grid (about 62 texels a
// metre, nearest-filtered), every piece outlined by a one-texel ink groove and bevelled (a lit upper-left
// lip, a shaded lower-right one) so it reads as carved and inlaid turquoise and gold, not as painted light.
// The floor's coarse emissive voxels are stripped by DomainSet; this decal replaces them.
import * as THREE from 'three';
import { sigilRelief } from '../models/props/serketDomain';
import { GLYPHS } from '../models/props/helpers';
import { hash3 } from '../../engine/math/rand';
import { globalUniforms } from '../../engine/render/VoxelMaterial';
import type { SetUniforms } from './DomainSet';

const N = 2048;
const SPAN = 32.8; // metres across (the inlay lies inside r < 16.4, on the flat of the bowl)
const TAU = Math.PI * 2;

// codes (the shader's palette, docs/STYLE.md turquoise and gold)
const T_DK = 1, T_MID = 2, T_LT = 3, T_HI = 4, G_MID = 5, G_LT = 6, G_DK = 7;
// the slate itself: flag joints and chisel marks, drawn as soft shade over the lit floor (no ink groove)
const JOINT = 8, CHISEL = 9;

const oct = (x: number, z: number) => {
  const a = Math.abs(x), b = Math.abs(z);
  return Math.max(a, b, (a + b) * Math.SQRT1_2);
};

let MAP: THREE.DataTexture | null = null;

function bake(): THREE.DataTexture {
  const d = new Uint8Array(N * N);
  const px = SPAN / N;
  // hieroglyph frieze: 160 equal slots round the outer band
  const GR = 15.25, SLOTS = 160, slotW = (TAU * GR) / SLOTS, gp = slotW / 5;
  const STUDS = 60, studW = (TAU * 8.5) / STUDS;
  for (let j = 0; j < N; j++) {
    const z = SPAN / 2 - (j + 0.5) * px;
    for (let i = 0; i < N; i++) {
      const x = -SPAN / 2 + (i + 0.5) * px;
      const o = oct(x, z);
      if (o > 16.1) continue;
      let c = 0;
      const so = oct(x / 5.4, z / 5.4);
      if (so < 0.43) {
        // her sun, cut as a stepped octagon: a gilt boss, a turquoise field, a sunk gilt band
        // (sixteen engraved rays run out through the field)
        const ray = ((Math.atan2(z, x) / TAU) * 16 + 16) % 1;
        c = so < 0.1 ? G_LT : so >= 0.3 && so < 0.35 ? G_MID : so > 0.12 && (ray < 0.1 || ray > 0.9) ? T_LT : T_MID;
      } else if (o < 7.7) {
        const s = sigilRelief(x / 5.4, -z / 5.4);
        if (s.h >= 4) c = G_LT;
        else if (s.inlay) c = G_MID;
        else if (s.h >= 2) {
          // the chitin: a ridge down each claw, segment lines cut across it
          const seg = ((Math.hypot(x, z) / 5.4) * 16) % 1;
          c = seg < 0.09 ? T_DK : s.h === 3 ? T_LT : T_MID;
        }
        else if (s.h === 1) c = G_MID;
      } else if (o > 8.2 && o < 8.8) {
        // the inner band: two turquoise fillets with gilt lozenges between them
        if ((o > 8.26 && o < 8.34) || (o > 8.66 && o < 8.74)) c = T_MID;
        else {
          const a = Math.atan2(z, x) + Math.PI;
          const sl = ((a * 8.5) % studW) - studW / 2;
          const k = Math.abs(sl) / 0.17 + Math.abs(o - 8.5) / 0.11;
          if (k < 1) c = k < 0.45 ? G_LT : G_MID;
          else if (Math.abs(sl) < 0.02 && Math.abs(o - 8.5) < 0.05) c = G_DK;
        }
      } else if (o > 14.6 && o < 16.0) {
        // the outer band: fillets in and out, a frieze of her glyphs reading round the ring
        if ((o > 14.62 && o < 14.7) || (o > 15.9 && o < 15.98)) c = T_MID;
        else if (o > 14.95 && o < 15.55) {
          const a = Math.atan2(z, x) + Math.PI;
          const s = a * GR;
          const slot = Math.floor(s / slotW) % SLOTS;
          if (slot % 8 === 7) {
            // a gilt divider every eighth slot
            const lx = s - (Math.floor(s / slotW) + 0.5) * slotW;
            if (Math.abs(lx) < 0.05) c = G_MID;
          } else {
            const g = GLYPHS[Math.floor(hash3(slot, 3, 11) * GLYPHS.length)];
            const w = g[0].length;
            const col = Math.floor((s - Math.floor(s / slotW) * slotW) / gp) - Math.floor((5 - w) / 2);
            const row = 4 - Math.floor((o - 14.95) / 0.12);
            if (col >= 0 && col < w && row >= 0 && row < 5 && g[row][col] === '#') c = T_LT;
          }
        }
      } else if (o > 8.9 && o < 14.5) {
        // twelve spokes, each with a lozenge at its middle and an arrow tip at the outer band
        const r = Math.hypot(x, z);
        const a = Math.atan2(z, x);
        const sa = Math.round((a / TAU) * 12) * (TAU / 12);
        const off = r * Math.sin(a - sa);
        const along = r * Math.cos(a - sa);
        const ao = Math.abs(off);
        const mid = Math.abs(along - 11.7);
        if (mid / 0.42 + ao / 0.16 < 1) c = mid / 0.42 + ao / 0.16 < 0.5 ? G_LT : G_MID;
        else if (along > 13.7 && along < 14.4 && ao < (14.4 - along) * 0.32) c = G_MID;
        else if (ao < 0.035) c = T_MID;
      }
      if (!c && o < 16.0) {
        // the flags: octagonal courses 2.2 m deep, each cut into blocks; a few chisel scratches
        const ring = Math.floor(o / 2.2);
        const segs = 8 + ring * 5;
        const a01 = (Math.atan2(z, x) + Math.PI) / TAU;
        const fa = (a01 * segs) % 1;
        const wr = 0.03 / ((TAU * Math.max(o, 1)) / segs);
        if (o % 2.2 < 0.03 || (ring > 0 && (fa < wr || fa > 1 - wr))) c = JOINT;
        else if (hash3(i >> 2, j >> 2, 31) < 0.012 && hash3(i, j, 32) < 0.5) c = CHISEL;
      }
      d[j * N + i] = c;
    }
  }
  // bevel: a lit upper-left lip and a shaded lower-right one on the turquoise pieces
  const out = d.slice();
  for (let j = 1; j < N - 1; j++)
    for (let i = 1; i < N - 1; i++) {
      const c = d[j * N + i];
      if (c !== T_MID && c !== T_LT) continue;
      if (d[(j + 1) * N + i - 1] === 0 || d[j * N + i - 1] === 0) out[j * N + i] = T_HI;
      else if (d[(j - 1) * N + i + 1] === 0 || d[j * N + i + 1] === 0) out[j * N + i] = T_DK;
    }
  const t = new THREE.DataTexture(out, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** the inlay decal, laid on the floor's flat heart (local to the arena group, floor top at y = 0) */
export function domainInlay(u?: SetUniforms): THREE.Mesh {
  MAP ??= bake();
  const geo = new THREE.PlaneGeometry(SPAN, SPAN);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: MAP },
      uPx: { value: 1 / N },
      uTime: globalUniforms.uTime,
      uDis: u?.uDis ?? { value: 0 },
      uOrigin: u?.uOrigin ?? { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vW;
      void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uPx, uTime, uDis; uniform vec3 uOrigin;
      varying vec2 vUv; varying vec3 vW;
      float tdHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float code(vec2 uv){ return floor(texture2D(uMap, uv).r * 255.0 + 0.5); }
      float inl(vec2 uv){ float c = code(uv); return step(0.5, c) * step(c, 7.5); }
      void main(){
        // burns away with the rest of the set (DomainSet setMaterial)
        float tdN = tdHash(floor(vW * 2.5)) * 0.55 + tdHash(floor(vW * 0.45)) * 0.45;
        if (uDis > 0.0 && length(vW - uOrigin) + tdN * 5.0 < uDis) discard;
        vec2 tc = (floor(vUv / uPx) + 0.5) * uPx;
        float c = code(tc);
        vec3 col; float a = 1.0;
        if (c < 0.5 || c > 7.5) {
          // the ink groove round every inlaid piece (one texel)
          float n = inl(tc + vec2(uPx, 0.0)) + inl(tc - vec2(uPx, 0.0)) + inl(tc + vec2(0.0, uPx)) + inl(tc - vec2(0.0, uPx));
          if (n > 0.5) { col = vec3(0.102, 0.055, 0.031); a = 0.88; }
          else if (c > 8.5) { col = vec3(0.62, 0.68, 0.74); a = 0.22; }
          else if (c > 7.5) { col = vec3(0.08, 0.09, 0.11); a = 0.55; }
          else discard;
        } else {
          if (c < 1.5) col = vec3(0.102, 0.431, 0.345);
          else if (c < 2.5) col = vec3(0.275, 0.706, 0.588);
          else if (c < 3.5) col = vec3(0.455, 0.816, 0.706);
          else if (c < 4.5) col = vec3(0.659, 0.910, 0.824);
          else if (c < 5.5) col = vec3(0.855, 0.643, 0.180);
          else if (c < 6.5) col = vec3(0.957, 0.784, 0.290);
          else col = vec3(0.478, 0.290, 0.063);
          // wear: a few texels a step duller, a hairline crack now and then
          vec2 tx = floor(vUv / uPx);
          float w = fract(sin(dot(tx, vec2(12.9898, 78.233))) * 43758.5453);
          col *= w < 0.08 ? 0.82 : 1.0;
          // her stone keeps a low jade breath in the turquoise; gold just catches it
          float jade = c < 4.5 ? 1.0 : 0.35;
          col *= 0.85 * (0.9 + 0.1 * fract(sin(dot(floor(tx / 2.0), vec2(7.13, 3.71))) * 917.3)) * (0.88 + jade * (0.08 + 0.04 * sin(uTime * 0.9 + length(vW.xz - uOrigin.xz) * 0.35)));
        }
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.004;
  mesh.renderOrder = 2;
  mesh.userData.dispose = () => {
    geo.dispose();
    mat.dispose();
  };
  return mesh;
}
