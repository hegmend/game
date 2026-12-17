/*
 * Стан головного меню: обрана база, вміст кузова, накладна, водій, відкриті вікна.
 * Без DOM і без three.js — лише дані й обробка дій, тож це легко тестувати.
 */
import { DEPOTS } from "../game/map.js";
import { computeLoad, MAX_CARGO_KG } from "../game/cargo.js";
import { DRIVERS } from "../game/walk.js";

/** Що змінилося після дії в меню — Game вирішує, що з цим робити. */
export const MenuEffect = Object.freeze({
  /** Дія не стосується меню. */
  NONE: "none",
  /** Змінився стан меню — перемалювати. */
  CHANGED: "changed",
  /** Змінився водій — скинути огляд персонажа. */
  DRIVER: "driver",
  /** Перемкнути огляд кузова / буса. */
  TOGGLE_VIEW: "toggle-view",
});

export class MenuState {
  constructor() {
    this.selectDepot(0);
    this.driverId = 0;
    this.showHelp = false;
    /** Місце в кузові, для якого відкрито вибір товару; -1 — вибір закрито. */
    this.slot = -1;
  }

  selectDepot(index) {
    this.depot = DEPOTS[index];
    this.slots = this.depot.load.slice();
    // На тіньовій промзоні заборонений товар за замовчуванням не вписують у накладну.
    this.declareIllegal = this.depot.start !== 2;
  }

  /** Вантаж, який вийде з поточним вибором. */
  get load() {
    return computeLoad(this.slots, this.depot, this.declareIllegal);
  }

  /** Чи можна почати рейс з таким вантажем. */
  get canStart() {
    const { kg } = this.load;
    return kg > 0 && kg <= MAX_CARGO_KG;
  }

  /** Обробити дію з меню (назва кнопки або клавіші). */
  apply(action) {
    if (action === "pause" || action === "close") {
      this.showHelp = false;
      this.slot = -1;
    } else if (action === "help") {
      this.showHelp = true;
    } else if (action === "next" || action === "prev") {
      const step = action === "next" ? 1 : DRIVERS.length - 1;
      this.driverId = (this.driverId + step) % DRIVERS.length;
      return MenuEffect.DRIVER;
    } else if (action === "preview" || action === "view") {
      return MenuEffect.TOGGLE_VIEW;
    } else if (action.startsWith("depot")) {
      this.selectDepot(+action.slice("depot".length));
    } else if (action.startsWith("slot")) {
      this.slot = +action.slice("slot".length);
    } else if (action.startsWith("sku")) {
      // "sku-1" звільняє місце
      this.slots[this.slot] = +action.slice("sku".length);
      this.slot = -1;
    } else if (action === "declare") {
      this.declareIllegal = !this.declareIllegal;
    } else {
      return MenuEffect.NONE;
    }
    return MenuEffect.CHANGED;
  }
}
