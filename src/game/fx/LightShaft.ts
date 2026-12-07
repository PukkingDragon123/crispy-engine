// Volumetric light shafts (moonlight through roof slits, sun through a doorway, jade light in Serket's
// domain): the slit (O + a·U + b·V) swept along L, drawn as the back faces of that parallelepiped. Each
// fragment marches the view ray through it in unit space, integrating soft ragged edges, slat streaks,
// drifting dust and a fade toward the far end. Additive; `uDensity` fades it.
import * as THREE from 'three';
import { globalUniforms } from '../../engine/render/VoxelMaterial';

/**
 * A shaft of cold light: the slit (O + a·U + b·V) swept along L. Rendered as the
 * back faces of that parallelepiped; each fragment marches the view ray through
 * it in unit space, integrating soft ragged edges, slat streaks, drifting dust
 * and a fade toward the floor.
 */
export function shaftMaterial(O: THREE.Vector3, U: THREE.Vector3, Vv: THREE.Vector3, L: THREE.Vector3, color: number, density: number) {
  const inv = new THREE.Matrix4().makeBasis(U, Vv, L).setPosition(O).invert();
  return new THREE.ShaderMaterial({
    uniforms: { uInv: { value: inv }, uTime: globalUniforms.uTime, uDensity: { value: density }, uColor: { value: new THREE.Color(color) }, uK: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform mat4 uInv; uniform float uTime, uDensity, uK; uniform vec3 uColor;
      varying vec3 vW;
      void main(){
        vec3 rdW = vW - cameraPosition;
        float tEnd = length(rdW);
        rdW /= tEnd;
        vec3 ro = (uInv * vec4(cameraPosition, 1.0)).xyz;
        vec3 rd = (uInv * vec4(rdW, 0.0)).xyz + vec3(1e-6);
        vec3 ia = 1.0 / rd;
        vec3 ta = -ro * ia, tb = (1.0 - ro) * ia;
        vec3 tmn = min(ta, tb), tmx = max(ta, tb);
        float tn = max(max(tmn.x, tmn.y), max(tmn.z, 0.0));
        float tf = min(min(min(tmx.x, tmx.y), tmx.z), tEnd);
        if (tf <= tn) discard;
        float acc = 0.0;
        for (int i = 0; i < 8; i++) {
          float t = mix(tn, tf, (float(i) + 0.5) / 8.0);
          vec3 q = ro + rd * t;
          float rag = 0.06 * sin(q.z * 9.0 + q.y * 3.0) + 0.04 * sin(q.z * 23.0 - q.x * 5.0);
          float e = smoothstep(0.0, 0.22, q.x + rag) * smoothstep(0.0, 0.22, 1.0 - q.x + rag) * smoothstep(0.0, 0.2, q.y) * smoothstep(0.0, 0.2, 1.0 - q.y);
          float slat = 0.72 + 0.28 * sin(q.x * 31.0 + sin(q.y * 6.0) * 1.5);
          float along = smoothstep(0.0, 0.08, q.z) * (1.0 - smoothstep(0.82, 1.0, q.z));
          vec3 wp = cameraPosition + rdW * t;
          float dust = 0.65 + 0.35 * sin(wp.x * 3.1 + uTime * 0.27) * sin(wp.y * 2.3 - uTime * 0.19 + wp.z * 1.7);
          acc += e * slat * along * dust;
        }
        float a = acc / 8.0 * (tf - tn) * uDensity * uK;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
}


/** a shaft mesh (box geometry over the parallelepiped) with its material; `place()` moves it to a new frame */
export function lightShaft(O: THREE.Vector3, U: THREE.Vector3, V: THREE.Vector3, L: THREE.Vector3, color: number, density: number) {
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
  const basis = new THREE.Matrix4().makeBasis(U, V, L).setPosition(O);
  geo.applyMatrix4(basis);
  const mat = shaftMaterial(O, U, V, L, color, density);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  return {
    mesh,
    mat,
    set density(v: number) {
      mat.uniforms.uDensity.value = v;
      mesh.visible = v > 0.002;
    },
    /** keep the march in step with the mesh's own world matrix (a shaft inside a moving group) */
    sync() {
      mesh.updateMatrixWorld();
      (mat.uniforms.uInv.value as THREE.Matrix4).multiplyMatrices(mesh.matrixWorld, basis).invert();
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
