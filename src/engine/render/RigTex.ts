// Whole-rig instancing: every part of a voxel rig merged into one geometry (each vertex tagged
// with its part), posed per instance from a float texture of part matrices. A horde of one rig
// then costs a single draw per level of detail (and one in the shadow pass) instead of one per
// part. The texture holds, for instance i and part p, the part's matrix as three texels (its top
// three rows) at matrix slot i * parts + p, RIG_ROW slots to a texture row.
//
// A material opts in with the USE_RIGTEX define and rigVertex() on its vertex shader: inside it
// `instanceMatrix` reads the vertex's part matrix for the drawn instance, so every chunk that
// transforms by the instance matrix (positions, normals, world position, the shadow depth pass)
// poses the part without further changes.
import * as THREE from 'three';
import { ensureVoxelGrid } from './VoxelDetail';

/** part matrices per texture row (3 texels each) */
export const RIG_ROW = 340;

export interface RigUniforms {
  uRigTex: { value: THREE.Texture | null };
  uRigParts: { value: number };
}

const PARS = /* glsl */ `
#ifdef USE_RIGTEX
attribute float aPart;
uniform highp sampler2D uRigTex;
uniform int uRigParts;
mat4 rigM;
mat4 rigFetch() {
  int m = gl_InstanceID * uRigParts + int(aPart + 0.5);
  int row = m / ${RIG_ROW};
  int col = (m - row * ${RIG_ROW}) * 3;
  vec4 a = texelFetch(uRigTex, ivec2(col, row), 0);
  vec4 b = texelFetch(uRigTex, ivec2(col + 1, row), 0);
  vec4 c = texelFetch(uRigTex, ivec2(col + 2, row), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}
#define instanceMatrix rigM
#endif
`;

/**
 * Patch a vertex shader for whole-rig instancing (a no-op unless USE_RIGTEX is defined). The
 * declarations go in front of `void main`, after anything the shader declared before it.
 */
export function rigVertex(shader: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }, u: RigUniforms) {
  shader.uniforms.uRigTex = u.uRigTex;
  shader.uniforms.uRigParts = u.uRigParts;
  shader.vertexShader = shader.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => `${PARS}\n${m}\n#ifdef USE_RIGTEX\n  rigM = rigFetch();\n#endif\n`);
}

/** the shadow-pass depth material of a rig-textured mesh */
export function rigDepthMaterial(u: RigUniforms) {
  const m = new THREE.MeshDepthMaterial();
  m.defines = { USE_RIGTEX: '' };
  m.onBeforeCompile = (sh) => rigVertex(sh, u);
  m.customProgramCacheKey = () => 'rig-depth-1';
  return m;
}

/** the per-instance part matrices of one rig-textured mesh (CPU copy + texture) */
export class RigTexture {
  readonly data: Float32Array;
  readonly tex: THREE.DataTexture;
  readonly u: RigUniforms;
  private w = RIG_ROW * 3;
  constructor(public parts: number, public cap: number) {
    const rows = Math.max(1, Math.ceil((parts * cap) / RIG_ROW));
    this.data = new Float32Array(this.w * rows * 4);
    this.tex = new THREE.DataTexture(this.data, this.w, rows, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.flipY = false;
    this.u = { uRigTex: { value: this.tex }, uRigParts: { value: parts } };
  }
  /** part `p` of instance `i` gets matrix `m` */
  set(i: number, p: number, m: THREE.Matrix4) {
    const e = m.elements, d = this.data, o = (i * this.parts + p) * 12;
    d[o] = e[0];
    d[o + 1] = e[4];
    d[o + 2] = e[8];
    d[o + 3] = e[12];
    d[o + 4] = e[1];
    d[o + 5] = e[5];
    d[o + 6] = e[9];
    d[o + 7] = e[13];
    d[o + 8] = e[2];
    d[o + 9] = e[6];
    d[o + 10] = e[10];
    d[o + 11] = e[14];
  }
  /** part `p` of instance `i` is not drawn (collapsed to a point) */
  hide(i: number, p: number) {
    this.data.fill(0, (i * this.parts + p) * 12, (i * this.parts + p + 1) * 12);
  }
  /** upload the first `n` instances (whole rows; a partial last row) */
  upload(n: number) {
    if (n <= 0) return;
    const t = this.tex, rowF = this.w * 4;
    const used = n * this.parts * 12;
    t.clearUpdateRanges();
    for (let s = 0; s < used; s += rowF) t.addUpdateRange(s, Math.min(rowF, used - s));
    t.needsUpdate = true;
  }
  dispose() {
    this.tex.dispose();
  }
}

/**
 * Merge a rig's part geometries (part-local coordinates, rig order) into one, each vertex tagged
 * with its part index (`aPart`). `positionsOnly` keeps just positions (a shadow-pass geometry).
 * The voxel detail grid is worked out per part first, so the merged parts keep their own.
 */
export function mergeRigParts(geos: THREE.BufferGeometry[], positionsOnly = false) {
  let nv = 0, ni = 0;
  const names = new Map<string, { size: number; ctor: new (n: number) => THREE.TypedArray; norm: boolean }>();
  for (const g of geos) {
    if (!positionsOnly) ensureVoxelGrid(g);
    const pos = g.getAttribute('position');
    if (!pos) continue;
    nv += pos.count;
    ni += g.index ? g.index.count : pos.count;
    for (const [name, a] of Object.entries(g.attributes)) {
      if (name === 'instFx' || (positionsOnly && name !== 'position') || names.has(name)) continue;
      const ba = a as THREE.BufferAttribute;
      names.set(name, { size: ba.itemSize, ctor: (ba.array as THREE.TypedArray).constructor as new (n: number) => THREE.TypedArray, norm: ba.normalized });
    }
  }
  const out = new THREE.BufferGeometry();
  const arrs = new Map<string, THREE.TypedArray>();
  for (const [name, s] of names) arrs.set(name, new s.ctor(nv * s.size));
  const part = new Float32Array(nv);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  geos.forEach((g, p) => {
    const pos = g.getAttribute('position');
    if (!pos) return;
    const n = pos.count;
    for (const [name, s] of names) {
      const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
      if (a && a.itemSize === s.size) arrs.get(name)!.set(a.array as ArrayLike<number>, vo * s.size);
    }
    part.fill(p, vo, vo + n);
    if (g.index) {
      const src = g.index.array;
      for (let k = 0; k < src.length; k++) idx[io + k] = src[k] + vo;
      io += src.length;
    } else {
      for (let k = 0; k < n; k++) idx[io + k] = vo + k;
      io += n;
    }
    vo += n;
  });
  for (const [name, s] of names) out.setAttribute(name, new THREE.BufferAttribute(arrs.get(name)!, s.size, s.norm));
  out.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  // the detail grid is per part (worked out above), not for the merged whole
  out.userData.__pxv = 1;
  out.computeBoundingSphere();
  return out;
}
