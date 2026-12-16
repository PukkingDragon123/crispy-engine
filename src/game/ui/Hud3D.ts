// 3D HUD layer: the painted 2D HUD canvas is composited in WebGL and real
// voxel models sit on top of it in the lower part of the HUD — the revolver
// cylinder (rounds in chambers, spins per shot with motion ghosts, swings out on
// reload, spits brass that tumbles off the screen), the beating wrapped heart on the soul vessel's
// medallion (health and stamina are the soul and venom vessels, HudVessels.ts) and
// (the consumables are painted illustrations in their pockets, Hud.ts + ItemArt). The upper and
// framing pieces are painted, inked 2D UI drawn into the canvas at screen resolution
// (Hud.painters, ui/InkPanel): this class paints the purse coin, the mission notes, the
// outlaw readouts and the carried-guns belt (ArsenalHud.paint). cutIn() no longer draws anything on
// screen: it hands every big moment to the in-world cutscene director
// (cine/Cinema.ts: boss arrivals, area titles, voxel title stamps).
// Also hosts: the BULLET ROW (big 3D rounds standing on the tarot pile, HudBullets.ts),
// the heart's living light (HudHeartFx.ts), the long-gun magazines and treasure (3D) and the
// painted gun belt (ArsenalHud.ts), the 3D tarot cards (TarotBar.ts), the MISSION PAPER notes (2D,
// MissionPaper.ts) and the outlaw readouts — tin star, tally plank, wave plaque,
// break stopwatch (2D, OutlawHud.ts) — and the pause board (the Blender UI kit's carved frame,
// planks, levers and cylinders, ui/kit/KitPause).
import * as THREE from 'three';
import type { Hud, HudPainter } from './Hud';
import { VoxelModel } from '../../engine/voxel/VoxelModel';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { globalUniforms, makeVoxelMaterial, VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { buildRigGeo, RigGeo, RigInstance, RigSpec } from '../../engine/voxel/Rig';
import { TOON } from '../models/style';
import { FaceQuads, RigEyes, EyeStyle } from '../fx/FaceFx';
import { TarotBar } from './TarotBar';
import { hudCylinder, hudRound, hudHeartRig } from '../models/props/hud';
import { KitPause } from './kit/KitPause';
import { HudBullets } from './HudBullets';
import { HeartFx } from './HudHeartFx';
import { MissionPaper, questFromObjective } from './MissionPaper';
import { OutlawHud } from './OutlawHud';
import { Cinema, type BossLike } from '../cine/Cinema';
import { ArsenalHud } from './ArsenalHud';
import { MoonCrestHud } from './MoonCrestHud';
import { SpriteBank, setGlintFx } from './HudSprites';
import { coarseGeo, coarseRig, flatMat, outline, setOutlinePx, HUD_COARSE } from './HudFlat';
import { PixelFx } from './HudKit';
import { LiquidVessel } from './HudVessels';
import { ItemArt } from './ItemArt';
import { BossBar3D, BountyRail3D } from './BossBar3D';

export interface CutInOpts {
  /** the subject's rig (a boss cut-in passes the boss rig) */
  geo?: RigGeo;
  eyes?: [EyeStyle, number];
  /** subject height in meters */
  height?: number;
  flip?: boolean;
  /** the boss itself: its arrival cutscene erupts at its feet */
  boss?: BossLike;
  /** where a small title stamp should stand (default: in front of the hunter) */
  at?: THREE.Vector3;
}

/** the beating heart's height on screen, HUD px */
const HEART_PX = 38;
const CR = 14; // cylinder radius in voxels
const CL = 10; // cylinder length in voxels
const CH = 8.4; // chamber distance from axis
const HR = 3.3; // chamber radius

function chamberAngle(i: number, n: number) {
  return Math.PI / 2 - (i / n) * Math.PI * 2;
}

function cylinderModel(n: number) {
  const m = new VoxelModel('hud_cyl_' + n);
  const I = TOON.iron;
  for (let x = -CR; x <= CR; x++)
    for (let y = -CR; y <= CR; y++) {
      const d = Math.hypot(x, y);
      if (d > CR + 0.35) continue;
      let hole = false, rimHole = false;
      for (let i = 0; i < n; i++) {
        const a = chamberAngle(i, n);
        const hd = Math.hypot(x - Math.cos(a) * CH, y - Math.sin(a) * CH);
        if (hd <= HR + 0.25) hole = true;
        else if (hd <= HR + 1.25) rimHole = true;
      }
      const a = Math.atan2(y, x);
      const seg = ((((Math.PI / 2 - a) / (Math.PI * 2)) * n) % 1 + 1) % 1;
      const flute = d > CR - 2.6 && Math.abs(seg - 0.5) < 0.12;
      const lit = (-x * 0.55 + y * 0.83) / Math.max(1, d);
      for (let z = 0; z < CL; z++) {
        if (hole) {
          if (z === 0) m.set(x, y, z, TOON.socket.dark);
          continue;
        }
        const edge = z === CL - 1 || z === 0;
        if (edge && d > CR - 0.8) continue; // bevel both faces
        if (flute && z > 1 && z < CL - 2) continue;
        let c = I.base;
        if (z === CL - 1) {
          // rear face, hand-painted: rim highlight arc, dark rings around chambers
          c = I.base;
          if (d > CR - 2.6) c = lit > 0.35 ? I.hi : lit < -0.45 ? I.shade : I.base;
          if (rimHole) c = I.dark;
        } else if (flute || (d > CR - 3.6 && Math.abs(seg - 0.5) < 0.2)) c = I.shade;
        else if (z === 0) c = I.shade;
        else if (lit > 0.6 && d > CR - 1.5) c = I.hi;
        m.set(x, y, z, c);
      }
    }
  // ratchet star + pin
  for (let x = -2; x <= 2; x++)
    for (let y = -2; y <= 2; y++) {
      if (Math.abs(x) + Math.abs(y) > 2) continue;
      m.set(x, y, CL, Math.abs(x) + Math.abs(y) === 0 ? I.hi : I.shade);
    }
  return m;
}

function roundModel(venom: boolean) {
  const m = new VoxelModel('hud_round');
  const B = TOON.brass;
  for (let x = -4; x <= 4; x++)
    for (let y = -4; y <= 4; y++) {
      const d = Math.hypot(x, y);
      for (let z = 0; z <= 8; z++) {
        if (z < 8 && d > HR - 0.3) continue;
        if (z === 8 && d > HR + 0.75) continue;
        let c = B.shade;
        if (z === 8) {
          c = d < 1.3 ? (venom ? TOON.serket.base : TOON.silver.hi) : d > HR - 0.2 ? ((-x + y) > 1 ? B.hi : B.base) : B.base;
          if (venom && d >= 1.3 && d < 2.2) c = TOON.serket.shade;
        }
        m.set(x, y, z, c);
      }
    }
  return m;
}

interface Casing {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rx: number;
  ry: number;
  wx: number;
  wy: number;
  life: number;
}

export class Hud3D implements HudPainter {
  scene = new THREE.Scene();
  /** the 2D HUD canvas quad, drawn first in its own pass */
  private base = new THREE.Scene();
  private texW = 0;
  private texH = 0;
  cam = new THREE.OrthographicCamera(0, 1, 0, -1, -4000, 4000);
  private tex: THREE.CanvasTexture;
  private quad: THREE.Mesh;
  private mat: VoxelMaterial;
  private ghostMat: VoxelMaterial;
  private faces = new FaceQuads();
  // cylinder
  private hinge = new THREE.Group();
  private cylGroup = new THREE.Group();
  private ghosts: THREE.Group[] = [];
  private cylN = 0;
  private rounds: THREE.Mesh[] = [];
  private roundGeo: THREE.BufferGeometry;
  private venomGeo: THREE.BufferGeometry;
  private spentGeo: THREE.BufferGeometry | null = null;
  private heart: RigInstance | null = null;
  private heartMat: VoxelMaterial;
  private beat = 0;
  private heartHurt = 0;
  private lastHp = -1;
  private casings: Casing[] = [];
  private lastPhase = '';
  private lastShown = 6;
  private insertT: number[] = [];
  // coin (2D pixel art, painted with the HUD)
  private coinSpin = 0;
  /** light catching metal, glass and gilt on the 2D pieces: pixel twinkles */
  private glints = new PixelFx(240, true, 62);
  private bank = SpriteBank.get();
  // bullet row, heart light, mission paper, outlaw furniture
  private bullets: HudBullets;
  private heartFx: HeartFx | null = null;
  private paper: MissionPaper;
  private outlaw: OutlawHud;
  private arsenal: ArsenalHud;
  /** Mark's moon medallion and crests, in the cylinder's place */
  private moonCrests: MoonCrestHud;
  private t = 0;
  private bustSpec: RigSpec | null = null;
  /** the player's revolver (for card art that shows Sundown armed) */
  gunSpec: RigSpec | null = null;
  private keyLight: THREE.DirectionalLight;
  /** the tarot ability cards (built lazily once the renderer and the player rig are known) */
  private tarot: TarotBar;
  /** health and stamina as living liquids (ui/HudVessels): the heart sits on the soul vessel's medallion */
  private soulV: LiquidVessel;
  private venomV: LiquidVessel;
  /** the boss's live bar across the top (ui/BossBar3D) */
  private bossBar: BossBar3D;
  private rail: BountyRail3D;

  constructor(private hud: Hud) {
    this.tex = this.makeTex();
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
    );
    this.quad.frustumCulled = false;
    this.base.add(this.quad);
    hud.canvas.style.display = 'none';
    hud.use3D = true;
    hud.painters.unshift(this);
    this.scene.add(this.glints.points);
    setGlintFx(this.glints);

    // the lower HUD pieces (cylinder, rounds, items, heart) read like 2D icons: low-res, flat-shaded, ink-outlined (ui/HudFlat)
    this.mat = flatMat();
    this.ghostMat = makeVoxelMaterial({ fog: false, transparent: true, opacity: 0.22 });
    this.ghostMat.depthWrite = false;
    this.ghostMat.depthTest = false;

    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6a4a30, 1.1));
    this.keyLight = new THREE.DirectionalLight(0xfff0d8, 2.4);
    this.keyLight.position.set(-0.45, 0.8, 1).normalize();
    this.scene.add(this.keyLight);
    const fill = new THREE.DirectionalLight(0x9fc4ff, 0.5);
    fill.position.set(0.8, -0.2, 0.6);
    this.scene.add(fill);

    this.roundGeo = buildVoxelGeometry(roundModel(false), { voxelSize: 1, pivot: [0.5, 0.5, 9] });
    this.venomGeo = buildVoxelGeometry(roundModel(true), { voxelSize: 1, pivot: [0.5, 0.5, 9] });
    this.hinge.add(this.cylGroup);
    this.scene.add(this.hinge);
    for (let g = 0; g < 3; g++) {
      const gg = new THREE.Group();
      this.ghosts.push(gg);
      this.hinge.add(gg);
    }
    // health: a real heart in old linen, beating
    this.heartMat = flatMat();
    try {
      const spec = coarseRig(hudHeartRig(), HUD_COARSE.heart, 0.22);
      this.heart = new RigInstance(buildRigGeo(spec, 'hud_heart_c' + HUD_COARSE.heart), { material: this.heartMat, castShadow: false });
      for (const m of Object.values(this.heart.meshes)) outline(m);
      this.scene.add(this.heart.root);
      this.heartFx = new HeartFx(this.heart, (spec.meta?.height as number) ?? 0.14, this.scene);
    } catch (e) {
      console.warn('[hud] heart failed', e);
    }
    this.scene.add(this.faces.mesh);

    this.bullets = new HudBullets(this.scene);
    this.paper = new MissionPaper(this.scene);
    this.outlaw = new OutlawHud(this.scene);
    this.arsenal = new ArsenalHud(this.scene, () => this.gunSpec);
    this.moonCrests = new MoonCrestHud(this.scene);

    this.tarot = new TarotBar(this.scene, hud);
    this.soulV = new LiquidVessel('soul', this.scene);
    this.venomV = new LiquidVessel('venom', this.scene);
    this.bossBar = new BossBar3D(this.scene);
    this.rail = new BountyRail3D(this.scene);

  }

  private makeTex() {
    const t = new THREE.CanvasTexture(this.hud.canvas);
    // painted at screen resolution (Hud.res): plain linear filtering keeps it 1:1 and crisp
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    this.texW = this.hud.canvas.width;
    this.texH = this.hud.canvas.height;
    return t;
  }

  private bustKey = '';
  /** the pause screen: the UI kit's carved board drops in over the paused game (ui/kit/KitPause) */
  showPause(open: boolean, actions?: { label: string; fn: () => void }[]) {
    KitPause.get().show(open, actions);
  }

  /** player rig spec (and its geometry cache key) used for the cut-in bust */
  setBust(spec: RigSpec, cacheKey: string, gun?: RigSpec) {
    this.bustSpec = spec;
    this.bustKey = cacheKey;
    this.gunSpec = gun ?? null;
  }

  private buildCylinder(n: number) {
    this.cylN = n;
    // the cylinder model exists for 5-9 chambers; long guns (drums) clamp here
    n = Math.max(5, Math.min(9, n));
    for (const g of [this.cylGroup, ...this.ghosts]) g.clear();
    // the floating magazine: the hi-res rusty cylinder (fallback: the simple procedural one)
    let geo: THREE.BufferGeometry;
    let geoZ = 0;
    let chambers: [number, number][] = [];
    let seat = 0.01;
    try {
      const hc = hudCylinder(n);
      const u = CR / hc.meta.radius; // HUD units per metre
      geo = coarseGeo(hc.model, HUD_COARSE.cylinder, hc.voxelSize * u, hc.pivot);
      geoZ = -hc.meta.rearZ * u;
      chambers = hc.meta.chambers.map(([x, y]) => [x * u, y * u]);
      const mkRound = (k: 'brass' | 'venom' | 'spent') => {
        const r = hudRound(k, n);
        seat = r.meta.seatOffset * u;
        return coarseGeo(r.model, HUD_COARSE.cylinder, r.voxelSize * u, r.pivot);
      };
      this.roundGeo = mkRound('brass');
      this.venomGeo = mkRound('venom');
      this.spentGeo = mkRound('spent');
    } catch (e) {
      console.warn('[hud] hi-res cylinder failed, using fallback', e);
      geo = buildVoxelGeometry(cylinderModel(n), { voxelSize: 1, pivot: [0.5, 0.5, CL] });
      chambers = Array.from({ length: n }, (_, i) => [Math.cos(chamberAngle(i, n)) * CH, Math.sin(chamberAngle(i, n)) * CH]);
    }
    const mk = (g: THREE.Group, mat: THREE.Material, keep: boolean) => {
      const body = new THREE.Mesh(geo, mat);
      if (keep) outline(body);
      body.position.z = geoZ;
      g.add(body);
      for (let i = 0; i < n; i++) {
        const r = new THREE.Mesh(this.roundGeo, mat);
        if (keep) outline(r);
        r.position.set(chambers[i][0], chambers[i][1], seat);
        r.userData.seat = seat;
        g.add(r);
        if (keep) this.rounds[i] = r;
      }
    };
    this.rounds = [];
    mk(this.cylGroup, this.mat, true);
    for (const g of this.ghosts) mk(g, this.ghostMat, false);
    this.insertT = new Array(n).fill(1);
  }

  /**
   * Big moments (boss arrivals, area names, ultimates, MOVE UNLOCKED, NECK SLICER...).
   * Nothing is drawn on screen any more: the in-world cutscene director plays them
   * (letterboxed boss eruptions, establishing shots, voxel title stamps).
   */
  cutIn(title: string, color = '#9dff3a', expr = 'angry', opts: CutInOpts = {}) {
    Cinema.cutIn(title, color, expr, opts);
  }

  // ================================================================ the 2D pieces (called from Hud.update)
  paint(c: CanvasRenderingContext2D, dt: number) {
    const hud = this.hud;
    const A = hud.anchors;
    if (!(hud.visible && A.slide < 0.98)) return;
    const s = hud.scale;
    {
      const st = hud.last;
      const quests = st?.quests ?? (st?.objective ? [questFromObjective(st.objective)] : []);
      for (const [id, ok] of hud.questEnds) this.paper.end(id, ok);
      hud.questEnds.clear();
      this.paper.paint(c, dt, quests, A.paper, s, hud.recentToasts());
      hud.paperBottom = this.paper.bottom;
    }
    if (A.outlaw) this.outlaw.paint(c, dt, A.outlaw, s);
    this.arsenal.paint(c, A.arsenal, hud.res);
    this.paintCoin(c, dt);
  }

  /** the purse coin: the inked illustration of the real gold coin, turning (a 2D coin turn) */
  private paintCoin(c: CanvasRenderingContext2D, dt: number) {
    const co = this.hud.anchors.coin;
    this.coinSpin += dt * (1.1 + co.pop * 22);
    // the coin fills its medallion (the column's matched set)
    const S0 = Math.round((this.hud.leftCol?.d ?? 28) * 0.84), S = S0 + co.pop * 4;
    const cv = ItemArt.get('model:gold_coin', S0 * this.hud.res);
    if (!cv) return;
    const sx = Math.max(0.12, Math.abs(Math.cos(this.coinSpin)));
    const y = co.y - co.pop * 3;
    const sm = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = true;
    c.drawImage(cv, co.x - (S * sx) / 2, y - S / 2, S * sx, S);
    c.imageSmoothingEnabled = sm;
  }

  update(dt: number) {
    this.t += dt;
    const hud = this.hud;
    const s = hud.scale;
    const W = window.innerWidth, H = window.innerHeight;
    this.cam.left = 0;
    this.cam.right = W;
    this.cam.top = 0;
    this.cam.bottom = -H;
    this.cam.updateProjectionMatrix();
    // the lower pieces' ink line: one HUD pixel and a bit, like the 2D art's outlines
    setOutlinePx(s * 1.25, W, H);
    this.quad.position.set(W / 2, -H / 2, -3000);
    this.quad.scale.set(W, H, 1);
    if (hud.canvas.width !== this.texW || hud.canvas.height !== this.texH) {
      this.tex.dispose();
      this.tex = this.makeTex();
      (this.quad.material as THREE.MeshBasicMaterial).map = this.tex;
    }
    this.tex.needsUpdate = true;
    this.faces.begin();
    const A = hud.anchors;
    const visible = hud.visible && A.slide < 0.98;

    // ------------------------------------------------ cylinder
    const cy = A.cyl;
    if (cy.n !== this.cylN) this.buildCylinder(cy.n);
    const vox = (cy.R * s) / (CR + 0.5); // css px per voxel
    this.hinge.visible = visible && !cy.hidden;
    const hx = cy.x * s - CR * vox * 1.05, hy = -cy.y * s;
    this.hinge.position.set(hx, hy + Math.sin(this.t * 1.6) * 2.5 * s, 0);
    this.hinge.scale.setScalar(vox);
    // floats, turned a little so its rusty depth shows; swings out on reload
    this.hinge.rotation.set(-0.18 - cy.open * 0.35 + Math.sin(this.t * 0.9) * 0.04, 0.32 - cy.open * 1.05 + Math.sin(this.t * 0.7) * 0.05, 0);
    const place = (g: THREE.Group, rot: number) => {
      g.position.set(CR * 1.05, 0, 0);
      g.rotation.set(0, 0, -rot);
    };
    place(this.cylGroup, cy.rot);
    const spd = Math.abs(cy.angVel);
    const ng = Math.min(3, Math.floor(spd / 5));
    this.ghosts.forEach((g, i) => {
      g.visible = i < ng;
      place(g, cy.rot + (i + 1) * 0.11 * Math.sign(cy.angVel));
    });
    // rounds: loaded / venom / insertion pop
    if (cy.shown > this.lastShown && cy.phase === 'insert') for (let i = this.lastShown; i < cy.shown && i < this.insertT.length; i++) this.insertT[i] = 0;
    for (let i = 0; i < this.rounds.length; i++) {
      const r = this.rounds[i];
      const loaded = i < cy.shown;
      r.visible = loaded;
      r.geometry = i < cy.venom ? this.venomGeo : this.roundGeo;
      this.insertT[i] = Math.min(1, this.insertT[i] + dt * 7);
      const k = this.insertT[i];
      r.position.z = (r.userData.seat ?? 0.01) + (1 - k) * 9;
      r.scale.setScalar(1 + (1 - k) * 0.5);
      for (const g of this.ghosts) {
        const gr = g.children[i + 1];
        if (gr) gr.visible = loaded;
      }
    }
    // eject: every spent case flies out and tumbles off screen
    if (cy.phase === 'eject' && this.lastPhase !== 'eject') {
      const n = this.rounds.length;
      for (let i = 0; i < n; i++) {
        const a = chamberAngle(i, n) - cy.rot;
        const mesh = outline(new THREE.Mesh(this.spentGeo ?? this.roundGeo, this.mat));
        mesh.scale.setScalar(vox);
        this.scene.add(mesh);
        const wx = hx + (CR * 1.05 - CR * 0.3) * vox + Math.cos(a) * CH * vox * 0.6;
        const wy = hy + Math.sin(a) * CH * vox;
        this.casings.push({ mesh, x: wx, y: wy, vx: (-120 - Math.random() * 220) * (s / 2), vy: (220 + Math.random() * 260) * (s / 2), rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 30, wy: (Math.random() - 0.5) * 30, life: 1.6 });
      }
    }
    this.lastPhase = cy.phase;
    this.lastShown = cy.shown;
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      c.vy -= 1500 * (s / 2) * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rx += c.wx * dt;
      c.ry += c.wy * dt;
      c.mesh.position.set(c.x, c.y, 50);
      c.mesh.rotation.set(c.rx, c.ry, 0);
      if (c.life <= 0 || c.y < -H - 60) {
        c.mesh.removeFromParent();
        this.casings.splice(i, 1);
      }
    }

    // ------------------------------------------------ heart
    if (this.heart) {
      const hh = A.heart;
      const hr = this.heart;
      hr.root.visible = visible;
      const frac = Math.max(0, Math.min(1, hh.frac));
      if (this.lastHp >= 0 && frac < this.lastHp - 0.003) this.heartHurt = 1;
      this.lastHp = frac;
      this.heartHurt = Math.max(0, this.heartHurt - dt * 3);
      const bpm = 62 + (1 - frac) * 100;
      this.beat = (this.beat + dt * (bpm / 60)) % 1;
      const ph = this.beat;
      const lub = Math.exp(-(((ph - 0.02) / 0.06) ** 2)) + 0.6 * Math.exp(-(((ph - 0.27) / 0.07) ** 2));
      const height = (hr.geo.spec.meta?.height as number) ?? 0.14;
      const hz = hh.z ?? 1;
      const sz = (HEART_PX * hz * s) / height;
      const sq = 1 + lub * 0.085 - this.heartHurt * 0.12;
      hr.root.scale.setScalar(sz);
      const n = hr.nodes;
      if (n['heart']) n['heart'].scale.set(sq * (1 + this.heartHurt * 0.05), sq, sq);
      for (const v of ['aorta', 'pulmonary', 'vena']) if (n[v]) n[v].scale.setScalar(1 + lub * 0.12);
      // wraps loosen from the top down as health drains
      const axes = (hr.geo.spec.meta?.wrapAxes as [number, number, number][] | undefined) ?? [];
      for (let i = 0; i < 6; i++) {
        const w = n['wrap' + (i + 1)];
        if (!w) continue;
        const loosen = Math.max(0, Math.min(1, (1 - frac) * 6.5 - (5 - i)));
        const ax = axes[i] ?? [0, 1, 0];
        w.quaternion.setFromAxisAngle(new THREE.Vector3(ax[0], ax[1], ax[2]).normalize(), loosen * (0.35 + 0.08 * Math.sin(this.t * 3 + i)));
      }
      const shake = this.heartHurt * 4 * s;
      hr.root.position.set(hh.x * s + (Math.random() - 0.5) * shake, -hh.y * s + (Math.random() - 0.5) * shake, 0);
      hr.root.rotation.set(0.1, Math.sin(this.t * 0.6) * 0.45, Math.sin(this.t * 0.8) * 0.05);
      const tint = this.heartMat.userData.tint.value;
      const low = frac < 0.3 ? 0.5 + 0.5 * Math.sin(this.t * 10) : 0;
      tint.setRGB(1 + this.heartHurt * 0.4 + low * 0.25, 1 - this.heartHurt * 0.2, 1 - this.heartHurt * 0.2);
      this.heartFx?.update(dt, Math.min(1, lub), frac, this.heartHurt, this.t, hh.x, hh.y, HEART_PX * 0.45 * hz, s, visible);
    }

    // ------------------------------------------------ the soul and venom vessels
    this.soulV.update(dt, A.soul, s, visible);
    this.venomV.update(dt, A.venom, s, visible);
    this.bossBar.update(dt, A.boss ?? null, s, visible);
    this.rail.update(dt, A.rail ?? null, s, visible && A.slide < 0.98);


    // ------------------------------------------------ bullet row, outlaw readouts, mission paper
    this.bullets.update(dt, A.bullets, visible, s);
    this.outlaw.fx(dt, s, visible);
    this.paper.fx(dt, s, visible);
    this.glints.points.visible = visible;
    this.glints.update(dt, s);
    this.arsenal.update(dt, A.arsenal, visible, s, !!cy.hidden);
    this.moonCrests.update(dt, cy, hud.last?.weapon, visible && !!cy.hidden, s);
    Cinema.poll(this.hud);
    this.tarot.update(dt, W, H);
    this.faces.end(null);
  }

  render(renderer: THREE.WebGLRenderer) {
    this.bank.pump(renderer, 4);
    this.tarot.build(renderer, this.bustSpec, this.bustKey, this.gunSpec);
    this.bossBar.pump(renderer);
    const ac = renderer.autoClear;
    const lc = renderer.localClippingEnabled;
    const rim = globalUniforms.uRim.value;
    renderer.autoClear = false;
    renderer.localClippingEnabled = true;
    globalUniforms.uRim.value = 0;
    renderer.setRenderTarget(null);
    renderer.clearDepth();
    renderer.render(this.base, this.cam);
    renderer.clearDepth();
    renderer.render(this.scene, this.cam);
    globalUniforms.uRim.value = rim;
    renderer.autoClear = ac;
    renderer.localClippingEnabled = lc;
  }

  dispose() {
    this.glints.dispose();
    setGlintFx(null);
    const pi = this.hud.painters.indexOf(this);
    if (pi >= 0) this.hud.painters.splice(pi, 1);
    this.tarot.dispose();
    this.soulV.dispose();
    this.venomV.dispose();
    this.bossBar.dispose();
    this.rail.dispose();
    this.bullets.dispose();
    this.heartFx?.dispose();
    this.paper.dispose();
    this.outlaw.dispose();
    this.arsenal.dispose();
    this.moonCrests.dispose();
    this.hud.canvas.style.display = '';
    this.hud.use3D = false;
    this.tex.dispose();
  }
}
