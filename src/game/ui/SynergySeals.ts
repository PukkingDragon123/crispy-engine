// SYNERGY SEALS on the live 3D lower HUD: each lit build synergy (run/Synergies) sets a carved gold
// scarab seal beside the revolver cylinder, over the tarot pile. The scarab is sculpted (rake-toothed
// clypeus, domed pronotum, split wing cases with their striae, six jointed legs) and carries a
// cut cabochon in the synergy's colour on its back. They are drawn like the rest of the lower HUD:
// a 2x coarser voxel grid, flat colour with one shade step and a crisp ink outline (ui/HudFlat). A new
// seal drops in spinning with a burst of pixel sparks in its gem colour; lit seals bob and glint.
// The synergy's name shows once, small, beside its seal as it lands, and fades (no banner: the seal says it).
// Each seal sits on the UI kit's roped medallion (a Blender kit bake on the HUD's canvas, behind the 3D seal).
import * as THREE from 'three';
import type { Hud, HudPainter } from './Hud';
import { text3dReveal, text3dWidth } from './Text3D';
import { sculpt, PixelFx, fbm3, h3, len2, clamp01, segD, TAU } from './HudKit';
import { coarseGeo, flatMat, outline } from './HudFlat';
import { VF } from '../../engine/voxel/VoxelModel';
import type { VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { KitBake, drawKit } from './kit/KitBake';

const GOLD = { hi: 0xffe08a, base: 0xd8a640, shade: 0xa0742a, dark: 0x6a4618 };
const LAPIS = { base: 0x2b50a6, hi: 0x5079cf };
/** sculpt scale (the grid is coarsened by it again) */
const K = 2;

/** the scarab, back toward +z, head toward +y (sculpted at K x, units below in seal voxels) */
function scarabModel() {
  const legs: [number, number, number, number, number, number][] = [];
  for (const s of [1, -1])
    for (const [ay, kx, ky, fx, fy] of [
      [7.5, 9.5, 10.5, 11.5, 13.5],
      [1.5, 10.5, 1.0, 12.5, -1.5],
      [-4.5, 9.0, -9.0, 10.0, -13.0],
    ] as const) {
      legs.push([s * 5.5, ay, s * kx, ky, 0, 0]);
      legs.push([s * kx, ky, s * fx, fy, 1, 0]);
    }
  const u = (v: number) => v / K;
  return sculpt('hud_syn_scarab', [-14 * K, -15 * K, -3 * K, 14 * K, 16 * K, 5 * K], (X, Y, Z) => {
    const x = u(X), y = u(Y), z = u(Z);
    // wing cases: one domed oval, the median suture a shallow groove
    const ex = x / 8.2, ey = (y + 3) / 9.6;
    const eR = Math.sqrt(ex * ex + ey * ey);
    const eTop = 3.4 * Math.sqrt(Math.max(0, 1 - eR * eR)) - (Math.abs(x) < 0.55 ? 0.6 : 0);
    let d = Math.max(eR - 1, z > 0 ? (z - eTop) / 3 : -z / 3 - 0.35);
    // pronotum: a wide dome, its front edge bowed
    const px = x / 7.2, py = (y - 7.6) / 3.9;
    const pR = Math.sqrt(px * px + py * py);
    const pTop = 2.7 * Math.sqrt(Math.max(0, 1 - pR * pR));
    d = Math.min(d, Math.max(pR - 1, z > 0 ? (z - pTop) / 2.7 : -z / 2.7 - 0.35));
    // the clypeus: a flat fan with six rake teeth along its front
    const cx = x / 5.6, cy = (y - 12.2) / 2.5;
    const teeth = y > 13 ? Math.max(0, Math.cos(Math.atan2(y - 10.5, x) * 13) * 0.9) : 0;
    d = Math.min(d, Math.max(Math.sqrt(cx * cx + cy * cy) - 1 + teeth * 0.16, Math.abs(z - 0.6) - 0.9));
    // legs: two tapering segments each, splayed from under the shell
    for (const [ax, ay, bx, by, seg] of legs) d = Math.min(d, segD(x, y, z, ax, ay, 0.2, bx, by, 0.1) - (seg ? 0.55 : 0.8));
    return d;
  }, (X, Y, Z, s) => {
    const x = u(X), y = u(Y), z = u(Z);
    const ex = x / 8.2, ey = (y + 3) / 9.6;
    const eR = Math.sqrt(ex * ex + ey * ey);
    if (z < 0.2) return [GOLD.dark, VF.SOLID];
    // the gem's lozenge bezel on the wing cases (the stone itself is its own piece; no round settings)
    const g = (Math.abs(x) / 3.9 + Math.abs(y + 3.2) / 4.4) * 4;
    if (eR < 1.02 && g > 4.1 && g < 5.2 && z > 2.4) return [s.ny > 0.2 ? GOLD.hi : GOLD.base, VF.SOLID | VF.METAL];
    // lapis inlay: the suture and two stripes on the pronotum
    if (eR < 1 && Math.abs(x) < 0.6 && y < 5.5) return [LAPIS.base, VF.SOLID];
    if (y > 5 && y < 10.5 && Math.abs(Math.abs(x) - 3.2) < 0.55 && z > 1.4) return [LAPIS.hi, VF.SOLID];
    // striae on the wing cases, worn bright on the crowns
    const stria = eR < 1 && Math.abs(Math.sin(x * 1.25)) < 0.18 && g > 5.2;
    const wear = fbm3(x * 0.4, y * 0.4, z * 0.4) > 0.62 || h3(X, Y, Z, 5) > 0.97;
    const lit = s.ny * 0.6 + s.nx * -0.35 + s.nz * 0.5;
    const c = stria ? GOLD.shade : lit > 0.62 || wear ? GOLD.hi : lit < 0.05 ? GOLD.shade : GOLD.base;
    return [c, VF.SOLID | VF.METAL];
  });
}

/** the stone: a tall faceted lozenge, a table on top and four crown facets falling to its points (white; each seal
 *  tints it). No round cabochons in the UI (docs/STYLE.md). */
function gemModel() {
  const u = (v: number) => v / K;
  return sculpt('hud_syn_gem', [-5 * K, -5 * K, 0, 5 * K, 5 * K, 5 * K], (X, Y, Z) => {
    const x = u(X), y = u(Y), z = u(Z);
    const r = Math.abs(x) / 3.9 + Math.abs(y) / 4.4;
    // flat crown facets (planes, not a dome) up to the table
    const top = Math.min(3.4, 1.2 + 3.6 * (1 - r));
    return Math.max(r - 1, z - top);
  }, (X, Y, Z, s) => {
    const x = u(X), y = u(Y), z = u(Z);
    // the table catches the light, the crown facets step down, a spark in the top-left
    if (z > 3.1) return [0xffffff, VF.SOLID | VF.GLOW];
    if (len2(x + 1.3, y - 1.2) < 0.9 && z > 2.2) return [0xffffff, VF.SOLID | VF.GLOW];
    const lit = clamp01(0.5 + s.ny * 0.45 - s.nx * 0.3);
    const c = lit > 0.62 ? 0xf2f2f2 : lit > 0.36 ? 0xc4c4c4 : 0x8a8a8a;
    return [c, VF.SOLID | VF.GLOW];
  });
}

interface Seal {
  id: string;
  root: THREE.Group;
  gem: THREE.Mesh;
  mat: VoxelMaterial;
  t: number;
  pop: number;
  gemC: THREE.Color;
  /** the name beside it while it lands (empty: quiet), and how long it has shown */
  name: string;
  nameT: number;
  /** the name's ink: the gem's colour, lifted toward cream */
  nameCol: string;
}

/** how long a landing seal's name stays (s) */
const NAME_LIFE = 2.4;

export class SynergySeals implements HudPainter {
  private root = new THREE.Group();
  private seals: Seal[] = [];
  private bodyGeo: THREE.BufferGeometry | null = null;
  private gemGeo: THREE.BufferGeometry | null = null;
  private bodyMat = flatMat();
  private fx = new PixelFx(140, true, 64);
  private t = 0;

  constructor(scene: THREE.Scene, private hud: Hud) {
    scene.add(this.root, this.fx.points);
    hud.painters.push(this);
  }

  has(id: string) {
    return this.seals.some((s) => s.id === id);
  }

  /** a synergy lit: its seal drops in with its name (quiet: already lit, e.g. after riding on to a new sub-area) */
  add(id: string, gem: number, quiet = false, name = '') {
    if (this.has(id)) return;
    this.bodyGeo ??= coarseGeo(scarabModel(), K, 1, [0, 0, 0]);
    this.gemGeo ??= coarseGeo(gemModel(), K, 1, [0, 0, 0]);
    const root = new THREE.Group();
    const body = outline(new THREE.Mesh(this.bodyGeo, this.bodyMat));
    const mat = flatMat();
    const gemC = new THREE.Color(gem);
    (mat.userData.tint as { value: THREE.Color }).value.copy(gemC);
    const gm = outline(new THREE.Mesh(this.gemGeo, mat));
    // seated in the bezel on the wing cases
    gm.position.set(0, -3.2 * K, 2.2 * K);
    root.add(body, gm);
    this.root.add(root);
    const s: Seal = { id, root, gem: gm, mat, t: Math.random() * 6, pop: quiet ? 0 : 1, gemC, name: quiet ? '' : name, nameT: 0, nameCol: '#' + gemC.clone().lerp(new THREE.Color(0xfff6e2), 0.45).getHexString() };
    this.seals.push(s);
    if (!quiet) this.burst(s, this.seals.length - 1);
  }

  /** where seal i sits (HUD px): a column climbing up beside the cylinder */
  private at(i: number) {
    const cy = this.hud.anchors.cyl;
    return { x: cy.x - cy.R * 2.05 - 16 - (i % 2) * 6, y: cy.y - cy.R * 0.2 - i * 31 };
  }

  private burst(s: Seal, i: number) {
    const p = this.at(i);
    const c0 = s.gemC.getHex();
    for (let k = 0; k < 22; k++) {
      const a = Math.random() * TAU, v = 40 + Math.random() * 90;
      this.fx.emit({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, drag: 3.5, ay: 60, life: 0.45 + Math.random() * 0.4, size: Math.random() < 0.3 ? 2 : 1, c0: 0xffffff, c1: c0, alpha: 1, flick: 0.5 });
    }
  }

  update(dt: number) {
    const hud = this.hud;
    const A = hud.anchors;
    const visible = hud.visible && A.slide < 0.98 && this.seals.length > 0;
    this.root.visible = visible;
    this.fx.points.visible = hud.visible;
    const s = hud.scale;
    this.fx.update(dt, s);
    if (!visible) return;
    this.t += dt;
    // one seal is ~30 css px tall (31 seal voxels, sculpted at K units each)
    const vox = (30 * s) / (31 * K);
    for (let i = 0; i < this.seals.length; i++) {
      const sl = this.seals[i];
      sl.t += dt;
      sl.pop = Math.max(0, sl.pop - dt * 1.4);
      const p = this.at(i);
      const k = sl.pop;
      // the drop: from above, overshooting, a spin that settles
      const drop = k * k * 60;
      const sc = vox * (1 + Math.sin((1 - k) * Math.PI) * 0.35 * Math.min(1, k * 3));
      sl.root.position.set(p.x * s, (-p.y + drop + Math.sin(sl.t * 1.7) * 1.2) * s, 0);
      sl.root.scale.setScalar(sc);
      sl.root.rotation.set(-0.35 + Math.sin(sl.t * 0.9) * 0.06, Math.sin(sl.t * 0.7) * 0.32 + k * k * TAU * 1.5, Math.sin(sl.t * 0.5) * 0.08);
      // a glint runs through the stone now and then
      const glint = Math.max(0, Math.sin(sl.t * 0.9 + i * 1.7)) ** 24;
      const tint = (sl.mat.userData.tint as { value: THREE.Color }).value;
      tint.copy(sl.gemC).multiplyScalar(1 + glint * 0.7 + k * 0.6);
    }
  }

  /** the landing seal's name: small type beside it, letters popping in, then it fades (HUD px) */
  paint(c: CanvasRenderingContext2D, dt: number) {
    const hud = this.hud;
    const on = hud.visible && hud.anchors.slide < 0.98;
    // the medallions the seals sit on (they show as a seal lands)
    const md = on && this.seals.length ? KitBake.medal('medallion', 26, hud.res) : null;
    if (md)
      for (let i = 0; i < this.seals.length; i++) {
        const p = this.at(i);
        drawKit(c, md, p.x - 13, p.y - 12, 1 - this.seals[i].pop);
      }
    for (let i = 0; i < this.seals.length; i++) {
      const sl = this.seals[i];
      if (!sl.name) continue;
      sl.nameT += dt;
      if (sl.nameT > NAME_LIFE) {
        sl.name = '';
        continue;
      }
      if (!on) continue;
      const p = this.at(i);
      const t = sl.nameT;
      const a = Math.min(1, t / 0.2) * Math.min(1, (NAME_LIFE - t) / 0.4);
      const name = sl.name.toUpperCase();
      // left of the seal, on its centre line; it never runs off the screen's left edge
      const x = Math.max(6 + text3dWidth(name), p.x - 20);
      c.globalAlpha = a;
      text3dReveal(c, name, Math.round(x), Math.round(p.y - 8 - (1 - Math.min(1, t / 0.3)) * 4), { face: sl.nameCol, align: 'right', depth: 1, shadow: 0.35 }, t / 0.4);
      c.globalAlpha = 1;
    }
  }

  dispose() {
    const pi = this.hud.painters.indexOf(this);
    if (pi >= 0) this.hud.painters.splice(pi, 1);
    this.root.removeFromParent();
    this.fx.dispose();
    for (const sl of this.seals) sl.mat.dispose();
    this.bodyMat.dispose();
    this.bodyGeo?.dispose();
    this.gemGeo?.dispose();
  }
}
