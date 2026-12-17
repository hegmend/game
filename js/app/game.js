/*
 * Гра цілком: меню, поточний рейс, рендерер, інтерфейс і введення.
 * Розподіляє дії гравця (меню чи рейс) і крутить головний цикл кадрів.
 */
import { Terrain } from "../game/terrain.js";
import { FIXED_STEP } from "../game/van.js";
import { Trip } from "../game/trip.js";
import { TripState } from "../game/states.js";
import { GameRenderer } from "../render/renderer.js";
import { bindInput } from "../ui/input.js";
import { GameUI } from "../ui/ui.js";
import { MenuEffect, MenuState } from "./menu.js";
import { FixedStepClock, frameSeconds } from "./fixed-step.js";
import { createHorn } from "./horn.js";
import { bindPointerCamera } from "./pointer-camera.js";

/** Як часто оновлювати HUD, мс (DOM дорогий, 60 разів на секунду не треба). */
const HUD_INTERVAL = 65;

export class Game {
  constructor({ canvas, uiRoot }) {
    this.terrain = new Terrain();
    this.renderer = new GameRenderer(canvas, this.terrain);
    this.menu = new MenuState();
    /** Вантаж для огляду в меню (перераховується лише при змінах меню). */
    this.previewLoad = null;
    this.trip = null;
    this.clock = new FixedStepClock(FIXED_STEP);
    this.lastTime = performance.now();
    this.lastHud = 0;
    this.playHorn = createHorn();

    const onAction = (action) => this.onAction(action);
    this.ui = new GameUI(onAction);
    this.keys = bindInput(onAction, () => this.onFocusLost());
    this.pointer = bindPointerCamera(uiRoot, () =>
      this.trip?.state === TripState.WALK ? this.trip.walk : null,
    );
  }

  start() {
    this.showMenu();
    const loop = (now) => {
      this.frame(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  showMenu() {
    this.previewLoad = this.menu.load;
    this.ui.menu(this.menu, this.renderer.cargoView);
  }

  /** Вікно втратило фокус: відпустити клавіші й поставити рейс на паузу. */
  onFocusLost() {
    this.pointer.reset();
    if (this.trip?.active) {
      this.trip.pause();
      this.ui.hud(this.trip);
    }
  }

  /** Після зміни стану гри не тягнемо затиснуті клавіші й залишок часу в новий стан. */
  resetInput() {
    this.keys.clear();
    this.pointer.reset();
    this.clock.reset();
  }

  onAction(action) {
    if (action === "start" || action === "retry") {
      this.startTrip();
    } else if (action === "menu") {
      this.openMenu();
    } else if (!this.trip) {
      this.menuAction(action);
    } else {
      this.tripAction(action);
    }
  }

  startTrip() {
    const { menu, renderer } = this;
    this.trip?.dispose();
    this.keys.clear();
    renderer.cabin = false;
    renderer.snap = true;
    this.trip = new Trip(
      this.terrain,
      menu.depot,
      menu.slots,
      menu.declareIllegal,
      Math.random,
      menu.driverId,
    );
    this.clock.reset();
    this.ui.hud(this.trip);
  }

  openMenu() {
    this.trip?.dispose();
    this.trip = null;
    this.renderer.cabin = false;
    this.keys.clear();
    this.showMenu();
  }

  menuAction(action) {
    const effect = this.menu.apply(action);
    if (effect === MenuEffect.NONE) return;
    if (effect === MenuEffect.DRIVER) {
      this.renderer.cargoView = false;
      this.renderer.timer = 0;
    }
    if (effect === MenuEffect.TOGGLE_VIEW) {
      this.renderer.cargoView = !this.renderer.cargoView;
    }
    this.showMenu();
  }

  tripAction(action) {
    const { trip, renderer } = this;
    if (trip.state === TripState.DRIVE && action === "view") {
      renderer.cabin = !renderer.cabin;
    }
    if (trip.state === TripState.DRIVE && action === "horn") this.playHorn();
    // Esc на карті закриває карту, а не ставить паузу.
    if (action === "pause" && trip.state === TripState.MAP) action = "map";

    const wasWalking = trip.walking;
    const prevState = trip.state;
    trip.action(action === "resume" ? "pause" : action);
    if (prevState !== trip.state) this.resetInput();
    if (wasWalking !== trip.walking) {
      renderer.snap = true;
      renderer.cabin = false;
    }
    this.ui.hud(trip);
  }

  frame(now) {
    const dt = frameSeconds(now, this.lastTime);
    this.lastTime = now;
    const trip = this.trip;
    if (trip) {
      this.clock.advance(dt, () => {
        const prevState = trip.state;
        trip.step(this.keys.held);
        if (trip.state === prevState) return false;
        this.keys.clear();
        this.pointer.reset();
        return true;
      });
      if (now - this.lastHud > HUD_INTERVAL || this.ui.cache !== trip.state) {
        this.ui.hud(trip);
        this.lastHud = now;
      }
    }
    this.renderer.frame(
      trip,
      this.menu.depot,
      trip?.load || this.previewLoad,
      dt,
      this.menu.driverId,
    );
  }
}
