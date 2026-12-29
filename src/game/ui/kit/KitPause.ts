// THE PAUSE AND SETTINGS BOARDS, built from the Blender UI kit (ui/kit/UiKit) as live 3D over the paused game:
//  - PAUSE: a carved walnut frame with its brass title plate, a stack of plank buttons (RESUME, SETTINGS, and
//    the scene's own actions), each with the kit's hover (brass straps, ember edges, a glint sweep) and press
//  - SETTINGS: the same frame, wider: brass lever sliders on their rails for the sound and the mouse speed (the
//    value set in small 3D type beside each), revolver-cylinder toggles (a loaded chamber turns under the
//    marker when on) for the on/off settings, a gilt divider between the columns, and a BACK plank
// The board drops in on one calm spring and slides away when done. It has its own small renderer and canvas
// (so it draws the same over a paused run, the cave or the menu), its own loop while open, and raycasts the
// pointer onto the pieces' proxies. Keys work too: arrows or WASD walk a highlight down the board, Enter (or
// Space) presses it, left/right move a focused lever or turn a focused cylinder (Esc is left to the scene).
// Used by Hud3D.showPause (the run and the cave), the hideout and the menu's SETTINGS.
import * as THREE from 'three';
import type { Engine } from '../../../engine/Engine';
import { UiKit, UiStage, KitButton, KitFrame, KitSlider, KitToggle, KitText, type InkStyle } from './UiKit';
import { getSettings, setSetting, type GameSettings } from '../Settings';
import { resetTutor } from '../TouchTutor';

export interface PauseAction {
  label: string;
  fn: () => void;
}

type SlKey = 'master' | 'music' | 'sfx' | 'voice' | 'sens';
const SLIDERS: { key: SlKey; label: string; min: number; max: number; show: (v: number) => string }[] = [
  { key: 'master', label: 'ALL SOUND', min: 0, max: 1, show: (v) => `${Math.round(v * 100)}` },
  { key: 'music', label: 'MUSIC', min: 0, max: 1, show: (v) => `${Math.round(v * 100)}` },
  { key: 'sfx', label: 'GUNS & DUST', min: 0, max: 1, show: (v) => `${Math.round(v * 100)}` },
  { key: 'voice', label: 'VOICES', min: 0, max: 1, show: (v) => `${Math.round(v * 100)}` },
  { key: 'sens', label: 'MOUSE SPEED', min: 0.2, max: 3, show: (v) => `x${v.toFixed(1)}` },
];

interface Btn {
  b: KitButton;
  fn: () => void;
}
interface Sld {
  key: SlKey;
  s: KitSlider;
  name: KitText;
  nameStr: string;
  y: number;
  st: InkStyle;
  proxy: THREE.Mesh;
  x: number;
  len: number;
  min: number;
  max: number;
  val: KitText;
  show: (v: number) => string;
}
interface Tgl {
  t: KitToggle;
  proxy: THREE.Mesh;
  label: KitText;
  name: string;
  x: number;
  y: number;
  st: InkStyle;
  on: () => boolean;
  fn: () => void;
}

/** the board's rows (kit metres) */
const ROW0 = 0.36, ROW = 0.15, BTN_STEP = 0.26;
const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

export class KitPause {
  private static inst: KitPause | null = null;
  static get(): KitPause {
    return (this.inst ??= new KitPause());
  }

  readonly root = document.createElement('div');
  shown = false;
  private cv = document.createElement('canvas');
  private r: THREE.WebGLRenderer | null = null;
  private stage = new UiStage({ mode: 'ortho' });
  private board = new THREE.Group();
  private page: 'pause' | 'settings' = 'pause';
  private mode: 'run' | 'menu' = 'run';
  private actions: PauseAction[] = [];
  private frame: KitFrame | null = null;
  private owned: { dispose(): void }[] = [];
  private btns: Btn[] = [];
  private slds: Sld[] = [];
  private tgls: Tgl[] = [];
  private BW = 1;
  private BH = 1;
  private ppu = 400;
  private mx = -1e4;
  private my = -1e4;
  private down = false;
  private drag: Sld | null = null;
  private hot: THREE.Object3D | null = null;
  /** keyboard focus: an index into the board's rows (-1 none); `kbd` while the keys lead (a mouse move hands back) */
  private focus = -1;
  private kbd = false;
  /** the drop-in (0 above the screen .. 1 settled), on the clock so a slow frame never stalls it */
  private k = 0;
  private t0 = 0;
  private leaving = false;
  private raf = 0;
  private last = 0;
  private scene: unknown = null;

  private constructor() {
    this.root.style.cssText = 'position:fixed;inset:0;z-index:30;display:none;background:rgba(12,7,3,0);transition:background .3s;touch-action:none';
    this.cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
    this.root.appendChild(this.cv);
    const cam = this.stage.camera as THREE.OrthographicCamera;
    cam.near = -4000;
    cam.far = 4000;
    this.stage.root.add(this.board);
    const at = (e: PointerEvent) => {
      this.mx = e.clientX;
      this.my = e.clientY;
    };
    this.cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      at(e);
      if (!this.shown || this.leaving) return;
      this.down = true;
      const hit = this.pick();
      const s = this.slds.find((q) => q.proxy === hit);
      if (s) {
        this.drag = s;
        this.slide(s);
        try {
          this.cv.setPointerCapture(e.pointerId);
        } catch {
          /* not capturable */
        }
        return;
      }
      const t = this.tgls.find((q) => q.proxy === hit);
      if (t) {
        t.fn();
        this.sfx('ui_click', 0.45, 1.1);
        this.syncToggles();
        return;
      }
      // (a click off the board in the menu folds it away)
      if (!hit && this.mode === 'menu' && !this.onBoard()) this.actions[0]?.fn();
    });
    this.cv.addEventListener('pointermove', (e) => {
      if (e.movementX || e.movementY || Math.abs(e.clientX - this.mx) + Math.abs(e.clientY - this.my) > 2) this.kbd = false;
      at(e);
      if (this.drag) this.slide(this.drag);
    });
    const up = (e: PointerEvent) => {
      at(e);
      const was = this.down;
      this.down = false;
      if (this.drag) {
        this.sfx('ui_click', 0.25, 1.3);
        this.drag = null;
        return;
      }
      if (!was || this.leaving) return;
      const hit = this.pick();
      const b = this.btns.find((q) => q.b.proxy === hit);
      if (b) {
        this.sfx('ui_click', 0.6, 1);
        b.fn();
      }
    };
    this.cv.addEventListener('pointerup', up);
    this.cv.addEventListener('pointercancel', () => {
      this.down = false;
      this.drag = null;
    });
    this.cv.addEventListener('pointerleave', () => {
      if (!this.drag) this.mx = this.my = -1e4;
    });
    for (const ev of ['mousedown', 'mouseup', 'click', 'wheel', 'contextmenu'])
      this.root.addEventListener(ev, (e) => {
        e.stopPropagation();
        if (ev === 'contextmenu') e.preventDefault();
      });
    window.addEventListener('resize', () => this.shown && this.fit());
    window.addEventListener('keydown', (e) => this.key(e));
    (window as unknown as { __kitPause?: KitPause }).__kitPause = this;
  }

  private get eng(): Engine | null {
    return ((window as unknown as { __engine?: Engine }).__engine ?? null) as Engine | null;
  }
  private sfx(name: string, volume = 0.5, pitch = 1) {
    try {
      this.eng?.audio.play(name, { volume, pitch });
    } catch {
      /* no audio */
    }
  }

  /** the board's rows in key order: the planks (pause), or the levers, the cylinders, then BACK (settings) */
  private rows(): THREE.Object3D[] {
    return [...this.slds.map((s) => s.proxy), ...this.tgls.map((t) => t.proxy), ...this.btns.map((b) => b.b.proxy)];
  }

  private key(e: KeyboardEvent) {
    if (!this.shown || this.leaving || e.ctrlKey || e.metaKey || e.altKey) return;
    const c = e.code;
    const up = c === 'ArrowUp' || c === 'KeyW', dn = c === 'ArrowDown' || c === 'KeyS';
    const lf = c === 'ArrowLeft' || c === 'KeyA', rt = c === 'ArrowRight' || c === 'KeyD';
    const ok = c === 'Enter' || c === 'NumpadEnter' || c === 'Space';
    if (!(up || dn || lf || rt || ok)) return;
    e.preventDefault();
    const rows = this.rows();
    if (!rows.length || (ok && e.repeat)) return;
    if (this.focus < 0 || this.focus >= rows.length || !this.kbd) {
      // the first key lights the row under the pointer (or the top one); a move key stops there
      const h = this.hot ? rows.indexOf(this.hot) : -1;
      const was = this.kbd && this.focus >= 0 && this.focus < rows.length;
      this.kbd = true;
      if (!was) this.focus = h >= 0 ? h : 0;
      if (!was && (up || dn)) return this.sfx('ui_hover', 0.3, 1.2);
    }
    const row = rows[this.focus];
    if (up || dn) {
      this.focus = (this.focus + (dn ? 1 : -1) + rows.length) % rows.length;
      this.sfx('ui_hover', 0.3, 1.2);
      return;
    }
    const s = this.slds.find((q) => q.proxy === row);
    const t = this.tgls.find((q) => q.proxy === row);
    const b = this.btns.find((q) => q.b.proxy === row);
    if (s && (lf || rt)) {
      const step = s.key === 'sens' ? 0.1 / (s.max - s.min) : 0.05;
      this.setF(s, s.s.value + (rt ? step : -step));
      this.sfx('ui_click', 0.2, 1.4);
    } else if (t && (lf || rt || ok)) {
      t.fn();
      this.sfx('ui_click', 0.45, 1.1);
      this.syncToggles();
    } else if (b && ok) {
      this.sfx('ui_click', 0.6, 1);
      b.fn();
    }
  }

  /** Esc while open: the SETTINGS page of a run's board steps back to the PAUSE page (true = handled); only Esc on
   *  the PAUSE page (or the menu's own settings) closes the board */
  back(): boolean {
    if (!this.shown || this.leaving || this.mode !== 'run' || this.page !== 'settings') return false;
    this.go('pause');
    return true;
  }

  /** open (the pause board with `actions` as planks; the menu opens straight onto the settings) or close */
  show(open: boolean, actions?: PauseAction[], mode: 'run' | 'menu' = 'run'): boolean {
    if (!open) {
      if (this.shown && !this.leaving) {
        this.leaving = true;
        this.t0 = performance.now();
        this.root.style.background = 'rgba(12,7,3,0)';
      }
      return true;
    }
    this.mode = mode;
    this.actions = actions ?? [];
    this.leaving = false;
    this.drag = null;
    this.down = false;
    if (!this.root.isConnected) document.body.appendChild(this.root);
    const fresh = !this.shown;
    if (!this.shown) {
      this.k = 0;
      this.t0 = performance.now();
      // (a run's board opens with RESUME lit, so the first Down already moves to the next plank)
      this.kbd = mode === 'run';
      this.focus = this.kbd ? 0 : -1;
    }
    // (a run's board belongs to its scene: a scene change under it folds it away)
    this.scene = this.eng?.current ?? null;
    this.shown = true;
    this.root.style.display = 'block';
    requestAnimationFrame(() => (this.root.style.background = 'rgba(12,7,3,0.5)'));
    this.go(mode === 'menu' ? 'settings' : 'pause');
    if (fresh && this.kbd) this.focus = 0;
    if (!this.raf) {
      this.last = performance.now();
      const loop = () => {
        this.raf = 0;
        if (!this.shown) return;
        const now = performance.now();
        const dt = Math.min(0.05, (now - this.last) / 1000);
        this.last = now;
        this.tick(dt);
        if (this.shown) this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }
    return true;
  }

  // ------------------------------------------------------------------ building
  private clear() {
    for (const t of this.tgls) t.label.dispose();
    for (const s of this.slds) s.name.dispose();
    for (const o of this.owned) o.dispose();
    this.owned = [];
    for (const c of [...this.board.children]) this.board.remove(c);
    this.btns = [];
    this.slds = [];
    this.tgls = [];
    this.frame = null;
    this.hot = null;
  }

  /** the title plate at about a third of the board's width */
  private titleK(kit: UiKit) {
    const cw = kit.meta.wood.title?.[0] ?? 0.34;
    return (this.BW * 0.33) / cw;
  }

  /** the plank length (between its ends) that holds every label of a stack */
  private plankW(kit: UiKit, labels: string[], min: number) {
    let w = min;
    for (const l of labels) {
      const t = kit.text(l, { size: kit.meta.btn.H * 0.4 });
      w = Math.max(w, t.width + 0.12);
      t.dispose();
    }
    return w;
  }

  /** a plank at (0, y) */
  private plank(kit: UiKit, label: string, y: number, fn: () => void, style: InkStyle = 'cream', w = 0.62) {
    const b = kit.button(label, { width: w, style });
    b.group.position.set(0, y, 0.02);
    this.board.add(b.group);
    this.owned.push(b);
    this.btns.push({ b, fn });
  }

  private text(kit: UiKit, s: string, x: number, y: number, size: number, style: InkStyle, align: 'left' | 'center' | 'right' = 'left') {
    const t = kit.text(s, { size, style, align, outline: false });
    t.group.traverse((o) => (o.frustumCulled = false));
    t.group.position.set(x, y, 0.016);
    this.board.add(t.group);
    return t;
  }

  private go(page: 'pause' | 'settings') {
    const kit = UiKit.peek();
    // the keys keep their place: back on the pause page they land on SETTINGS, a new page starts at its top
    // (the same page rebuilt, a plank relabelled, keeps its row)
    this.focus = !this.kbd ? -1 : page === this.page && this.owned.length ? this.focus : page === 'pause' && this.page === 'settings' ? 1 : 0;
    this.page = page;
    this.clear();
    if (!kit) {
      // (the kit is still loading: build when it lands)
      void UiKit.load().then(() => this.shown && this.page === page && this.go(page));
      return;
    }
    if (page === 'pause') {
      const list: PauseAction[] = [];
      if (this.actions[0]) list.push(this.actions[0]);
      list.push({ label: 'SETTINGS', fn: () => this.go('settings') });
      list.push(...this.actions.slice(1));
      const pw = this.plankW(kit, list.map((a) => a.label), 0.62);
      this.BW = Math.max(1.12, pw + 2 * kit.meta.btn.cap + 0.36);
      this.BH = 0.46 + list.length * BTN_STEP;
      this.frame = kit.frame('wood', this.BW, this.BH);
      this.frame.setTitle('PAUSED', this.titleK(kit));
      list.forEach((a, i) => this.plank(kit, a.label, this.BH / 2 - 0.34 - i * BTN_STEP, a.fn, i === 0 ? 'gilt' : 'cream', pw));
    } else {
      this.BW = 2.0;
      this.BH = 1.36;
      this.frame = kit.frame('wood', this.BW, this.BH);
      this.frame.setTitle('SETTINGS', this.titleK(kit));
      const st = getSettings();
      // the sliders column
      SLIDERS.forEach((d, i) => {
        const y = ROW0 - i * ROW;
        // a touch device aims with the thumb, so its speed slider reads AIM SPEED
        const name = d.key === 'sens' && this.eng?.input.touchDevice ? 'AIM SPEED' : d.label;
        const nameT = this.text(kit, name, -0.86, y, 0.04, 'ink');
        // the rail ends short of the value column so the figures sit clear of its end cap
        const len = 0.31, x = -0.235;
        const s = new KitSlider(kit, len);
        s.group.position.set(x, y - 0.03, 0.01);
        s.set((st[d.key] - d.min) / (d.max - d.min));
        for (let n = 0; n < 30; n++) s.update(0.05);
        this.board.add(s.group);
        const proxy = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.1, 0.13), proxyMat);
        proxy.position.set(x, y, 0.06);
        this.board.add(proxy);
        this.owned.push(proxy.geometry);
        const val = this.text(kit, d.show(st[d.key]), 0.02, y, 0.036, 'ink');
        this.owned.push(val);
        this.slds.push({ key: d.key, s, name: nameT, nameStr: name, y, st: 'ink', proxy, x, len, min: d.min, max: d.max, val, show: d.show });
      });
      // the gilt rule between the columns
      const div = kit.divider('gilt', 0.78);
      div.rotation.z = Math.PI / 2;
      div.position.set(0.15, ROW0 - 2 * ROW, 0.012);
      this.board.add(div);
      // the toggles column
      const eng = this.eng;
      const touch = !!eng?.input.touchDevice;
      const rows: { id: keyof GameSettings | 'full' | 'lesson'; name: string; on: () => boolean; fn: () => void }[] = [
        { id: 'invertY', name: touch ? 'INVERT AIM' : 'INVERT MOUSE', on: () => getSettings().invertY, fn: () => eng && setSetting(eng, 'invertY', !getSettings().invertY) },
        touch
          ? { id: 'lesson', name: 'TOUCH LESSON', on: () => false, fn: () => resetTutor() }
          : { id: 'autoPush', name: 'AUTO PUSH', on: () => !!eng?.input.autoPushDesktop, fn: () => eng && setSetting(eng, 'autoPush', !eng.input.autoPushDesktop) },
        { id: 'high', name: 'HIGH QUALITY', on: () => getSettings().high, fn: () => eng && setSetting(eng, 'high', !getSettings().high) },
        { id: 'gore', name: 'GORE', on: () => getSettings().gore, fn: () => eng && setSetting(eng, 'gore', !getSettings().gore) },
        {
          id: 'full', name: 'FULL SCREEN', on: () => !!document.fullscreenElement,
          fn: () => {
            try {
              if (document.fullscreenElement) void document.exitFullscreen();
              else void document.documentElement.requestFullscreen();
            } catch {
              /* not allowed here */
            }
          },
        },
      ];
      rows.forEach((rw, i) => {
        const y = ROW0 - i * ROW, x = 0.31;
        const t = new KitToggle(kit);
        t.group.scale.setScalar(0.78);
        t.group.position.set(x, y - 0.012, 0.02);
        t.set(rw.on());
        for (let n = 0; n < 30; n++) t.update(0.05);
        this.board.add(t.group);
        const label = this.text(kit, rw.name, x + 0.11, y, 0.04, rw.on() ? 'jade' : 'ink');
        const proxy = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.13), proxyMat);
        proxy.position.set(x + 0.25, y, 0.06);
        this.board.add(proxy);
        this.owned.push(proxy.geometry);
        this.tgls.push({ t, proxy, label, name: rw.name, x, y, st: rw.on() ? 'jade' : 'ink', on: rw.on, fn: rw.fn });
      });
      const back = this.mode === 'menu' ? this.actions[0] : { label: 'BACK', fn: () => this.go('pause') };
      if (back) this.plank(kit, back.label, -this.BH / 2 + 0.2, back.fn, 'gilt', this.plankW(kit, [back.label], 0.56));
    }
    this.frame.group.position.z = 0;
    this.board.add(this.frame.group);
    this.owned.push(this.frame);
    this.board.traverse((o) => (o.frustumCulled = false));
    this.fit();
  }

  /** the toggles follow their settings (a label lights jade when on), and the row under the keys' highlight
   *  writes its name in ember */
  private syncToggles() {
    const kit = UiKit.peek();
    if (!kit) return;
    const lit = this.kbd ? this.rows()[this.focus] : null;
    for (const g of this.tgls) {
      const on = g.on();
      if (on !== g.t.on) g.t.set(on);
      const st: InkStyle = lit === g.proxy ? 'ember' : on ? 'jade' : 'ink';
      if (st === g.st) continue;
      g.st = st;
      g.label.dispose();
      g.label = this.text(kit, g.name, g.x + 0.11, g.y, 0.04, st);
    }
    for (const s of this.slds) {
      const st: InkStyle = lit === s.proxy ? 'ember' : 'ink';
      if (st === s.st) continue;
      s.st = st;
      s.name.dispose();
      s.name = this.text(kit, s.nameStr, -0.86, s.y, 0.04, st);
    }
  }

  private slide(s: Sld) {
    const p = this.board.worldToLocal(new THREE.Vector3(this.mx, -this.my, 0));
    this.setF(s, (p.x - (s.x - s.len / 2)) / s.len);
  }

  /** a lever to a fraction of its rail: the setting follows, rounded to its figure */
  private setF(s: Sld, f: number) {
    f = Math.min(1, Math.max(0, f));
    s.s.set(f);
    let v = s.min + f * (s.max - s.min);
    if (s.key === 'sens') v = Math.round(v * 10) / 10;
    else v = Math.round(v * 100) / 100;
    const eng = this.eng;
    if (eng) setSetting(eng, s.key, v);
    s.val.set(s.show(v));
  }

  // ------------------------------------------------------------------ layout and frame loop
  private fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!this.r) {
      this.r = new THREE.WebGLRenderer({ canvas: this.cv, alpha: true, antialias: true, premultipliedAlpha: true });
      const main = this.eng?.renderer;
      this.r.toneMapping = main?.toneMapping ?? THREE.AgXToneMapping;
      this.r.toneMappingExposure = main?.toneMappingExposure ?? 0.92;
      this.r.outputColorSpace = THREE.SRGBColorSpace;
      this.r.setClearColor(0x000000, 0);
    }
    this.r.setPixelRatio(dpr);
    this.r.setSize(vw, vh, false);
    this.stage.resize(vw, vh);
    // the board fills most of the screen at any size (640x360 included), never past its edges
    this.ppu = Math.min((vw * 0.94) / (this.BW + 0.1), (vh * 0.9) / (this.BH + 0.12));
    this.stage.pxPerUnit = this.ppu;
    const kit = UiKit.peek();
    if (kit) this.stage.scene.environment = kit.env;
  }

  private onBoard() {
    const vw = window.innerWidth, vh = window.innerHeight;
    return Math.abs(this.mx - vw / 2) < (this.BW / 2) * this.ppu && Math.abs(this.my - vh / 2) < (this.BH / 2 + 0.08) * this.ppu;
  }

  private pick(): THREE.Object3D | null {
    const targets: THREE.Object3D[] = [...this.btns.map((b) => b.b.proxy), ...this.slds.map((s) => s.proxy), ...this.tgls.map((t) => t.proxy)];
    if (!targets.length || this.mx < -1e3) return null;
    this.stage.scene.updateMatrixWorld(true);
    return this.stage.pick(this.mx, this.my, targets);
  }

  private tick(dt: number) {
    if (!this.leaving && this.mode === 'run' && this.scene && this.eng && this.eng.current !== this.scene) this.show(false);
    const t = (performance.now() - this.t0) / 1000;
    if (this.leaving) {
      // it lifts away
      this.k = Math.min(this.k, 1 - 9 * t * t);
      if (this.k < -0.2) {
        this.shown = false;
        this.leaving = false;
        this.root.style.display = 'none';
        this.clear();
        return;
      }
    } else this.k = 1 - Math.exp(-7.5 * t) * Math.cos(8.5 * t); // one calm spring: a small overshoot, settled in ~0.6 s
    const vw = window.innerWidth, vh = window.innerHeight;
    // it drops in from above, a slight lean that settles
    this.stage.place(this.board, vw / 2, vh / 2 - (1 - this.k) * vh * 0.9, 1);
    this.board.rotation.z = (1 - Math.min(1, this.k)) * 0.06;
    this.hot = this.leaving ? null : this.kbd ? (this.rows()[this.focus] ?? null) : this.pick();
    this.cv.style.cursor = this.hot ? 'pointer' : 'default';
    for (const b of this.btns) {
      const h = this.hot === b.b.proxy;
      b.b.update(dt, h, h && this.down);
    }
    for (const s of this.slds) {
      s.s.update(dt);
      // a hovered (or held) lever lifts a touch
      const lift = this.drag === s ? 1.12 : this.hot === s.proxy ? 1.06 : 1;
      s.s.lever.scale.setScalar(s.s.lever.scale.x + (lift - s.s.lever.scale.x) * Math.min(1, dt * 14));
    }
    for (const t of this.tgls) {
      t.t.update(dt);
      const lift = this.hot === t.proxy ? 1.08 : 1;
      const k = t.t.group.scale.x / 0.78;
      t.t.group.scale.setScalar(0.78 * (k + (lift - k) * Math.min(1, dt * 14)));
    }
    if (this.page === 'settings') this.syncToggles();
    const r = this.r;
    if (!r) return;
    r.setRenderTarget(null);
    r.clear();
    r.render(this.stage.scene, this.stage.camera);
  }
}
