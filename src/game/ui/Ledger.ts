// TAB (the tin star on a phone): the ride's ledger is THOTH'S HALL now. The soul book rises out of
// the bottom of the screen and flies at the camera; the ride holds still behind it and the screen
// goes into Thoth's Hall (scenes/ThothHall, `book`), where the book lies open on its lectern under
// the lamp: this ride and every ride before it, the creatures, the guns and gear, the tarot, the
// records and the deaths (scenes/thoth/SoulBook). TAB, Esc from the lectern or RIDE ON fades back to
// exactly where the ride stopped. The hall is kept for the whole ride (built once, behind the
// loading screen; every later look is a short fade) and freed with the ride.
//
// The run reads `open` (the ride holds still while it is true), calls `toggle()` and `update()`, and
// `dispose()` on exit. The ride's own screen pieces (the 2D HUD, the touch layer) step aside while
// the hall has the screen and come back as they were.
import * as THREE from 'three';
import type { Engine } from '../../engine/Engine';
import type { RigSpec } from '../../engine/voxel/Rig';
import { ThothHall } from '../scenes/ThothHall';
import type { LiveRide } from '../scenes/thoth/SoulData';
import { closedSoulBook } from '../scenes/thoth/SoulBook';

export interface LedgerHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  hero: () => RigSpec | null;
  /** the ride in progress, for the book */
  live: () => LiveRide;
  /** the ride steps aside (true: its loops hush, its HUD hides) and comes back (false) */
  away: (on: boolean) => void;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Ledger {
  /** the hall has the screen, or the book is flying in or the fade is on its way back */
  open = false;
  private hall: ThothHall | null = null;
  private fly: { g: THREE.Group; dispose: () => void; t: number } | null = null;
  private hidden: { el: HTMLElement; v: string }[] = [];

  constructor(private engine: Engine, private host: LedgerHost) {}

  toggle(v = !this.open) {
    if (v && !this.open) this.begin();
    else if (!v && this.open && this.hall?.isOpen) this.hall.close();
  }

  /** the book flies up at the camera while the screen darkens; then the hall */
  private begin() {
    const e = this.engine;
    this.open = true;
    e.paused = true;
    e.input.setWantLock(false);
    this.host.away(true);
    this.hide(true);
    e.audio.play('paper_flutter', { volume: 0.5, pitch: 0.85 });
    e.audio.play('whoosh', { volume: 0.3, pitch: 0.75 });
    try {
      const b = closedSoulBook();
      this.fly = { ...b, t: 0 };
      this.host.scene.add(b.g);
      this.update(0);
    } catch (err) {
      console.warn('[ledger] book flight', err);
      this.fly = null;
    }
    void e.fadeOut(0.5, '#000').then(() => this.enter());
  }

  private enter() {
    this.fly?.dispose();
    this.fly = null;
    if (!this.hall) {
      this.hall = new ThothHall(this.engine, {
        hero: this.host.hero(),
        back: { scene: this.host.scene, camera: this.host.camera },
        book: true,
        live: () => this.host.live(),
        keep: true,
        onClosed: () => this.end(),
      });
    }
    void this.hall.open();
  }

  /** back on the trail, exactly where it stopped */
  private end() {
    const e = this.engine;
    this.hide(false);
    this.host.away(false);
    this.open = false;
    e.paused = false;
    e.input.setWantLock(true);
  }

  /** the ride's own DOM (the 2D HUD, the touch layer) steps aside; the engine's fade and bars stay */
  private hide(on: boolean) {
    const e = this.engine;
    if (on) {
      const keep = new Set<Element | null>([e.fadeEl, e.barTop, e.barBot, this.hall?.uiCanvas ?? null]);
      this.hidden = [];
      for (const el of Array.from(e.overlay.children) as HTMLElement[]) {
        if (keep.has(el)) continue;
        this.hidden.push({ el, v: el.style.visibility });
        el.style.visibility = 'hidden';
      }
    } else {
      for (const h of this.hidden) h.el.style.visibility = h.v;
      this.hidden = [];
    }
  }

  /** called by the run every frame while `open` (real time: the ride's own clock is stopped) */
  update(rdt: number) {
    const f = this.fly;
    if (f) {
      // up out of the bottom of the screen, turning its cover to you, right up to the lens
      f.t = Math.min(1, f.t + rdt / 0.5);
      const k = ease(f.t);
      const cam = this.host.camera;
      const lp = new THREE.Vector3(0.2 - 0.2 * k, -0.62 + 0.61 * k + Math.sin(k * Math.PI) * 0.1, -1.05 + 0.77 * k);
      f.g.position.copy(lp.applyQuaternion(cam.quaternion).add(cam.position));
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - (1 - k) * 0.95, (1 - k) * 0.9, -(1 - k) * 0.55));
      f.g.quaternion.copy(cam.quaternion).multiply(turn);
      f.g.updateMatrixWorld(true);
    }
    this.hall?.update(rdt);
  }

  dispose() {
    this.fly?.dispose();
    this.fly = null;
    this.hide(false);
    this.hall?.dispose();
    this.hall = null;
  }
}
