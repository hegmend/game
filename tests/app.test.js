/*
 * Логіка оболонки гри без браузера: меню, фіксований крок, клавіатура, тексти HUD,
 * розмітка меню (зокрема виправлена підсвітка вкладки бази).
 */
import { describe, expect, it, vi } from "vitest";
import { MenuEffect, MenuState } from "../js/app/menu.js";
import { FixedStepClock, frameSeconds } from "../js/app/fixed-step.js";
import { createKeyState } from "../js/ui/input.js";
import { menuHtml } from "../js/ui/menu-view.js";
import {
  compassHeading,
  gearLabel,
  goalText,
  resourcesHtml,
} from "../js/ui/hud-text.js";
import { CHECKPOINT, DEPOTS } from "../js/game/map.js";
import { MAX_CARGO_KG } from "../js/game/cargo.js";

describe("меню", () => {
  it("за замовчуванням — перша база з її стандартним вантажем", () => {
    const menu = new MenuState();
    expect(menu.depot).toBe(DEPOTS[0]);
    expect(menu.slots).toEqual(DEPOTS[0].load);
    expect(menu.slots).not.toBe(DEPOTS[0].load); // копія, а не той самий масив
    expect(menu.canStart).toBe(true);
  });

  it("вибір бази скидає вантаж і накладну", () => {
    const menu = new MenuState();
    expect(menu.apply("depot2")).toBe(MenuEffect.CHANGED);
    expect(menu.depot).toBe(DEPOTS[2]);
    expect(menu.slots).toEqual(DEPOTS[2].load);
    expect(menu.declareIllegal).toBe(false);
    menu.apply("depot1");
    expect(menu.declareIllegal).toBe(true);
  });

  it("місце в кузові: відкрити вибір, покласти товар, звільнити", () => {
    const menu = new MenuState();
    menu.apply("slot4");
    expect(menu.slot).toBe(4);
    menu.apply("sku2");
    expect(menu.slots[4]).toBe(2);
    expect(menu.slot).toBe(-1);
    menu.apply("slot4");
    menu.apply("sku-1");
    expect(menu.slots[4]).toBe(-1);
  });

  it("перевантаження блокує старт", () => {
    const menu = new MenuState();
    for (let i = 0; i < 6; i++) {
      menu.apply("slot" + i);
      menu.apply("sku4");
    }
    expect(menu.load.kg).toBeGreaterThan(MAX_CARGO_KG);
    expect(menu.canStart).toBe(false);
  });

  it("водії по колу в обидва боки", () => {
    const menu = new MenuState();
    expect(menu.apply("prev")).toBe(MenuEffect.DRIVER);
    expect(menu.driverId).toBe(2);
    menu.apply("next");
    menu.apply("next");
    expect(menu.driverId).toBe(1);
  });

  it("довідка, огляд кузова й невідомі дії", () => {
    const menu = new MenuState();
    menu.apply("help");
    expect(menu.showHelp).toBe(true);
    menu.apply("pause");
    expect(menu.showHelp).toBe(false);
    expect(menu.apply("view")).toBe(MenuEffect.TOGGLE_VIEW);
    expect(menu.apply("throttle")).toBe(MenuEffect.NONE);
  });

  it("активною підсвічено лише обрану базу (регресія)", () => {
    const menu = new MenuState();
    for (let d = 0; d < DEPOTS.length; d++) {
      menu.apply("depot" + d);
      const html = menuHtml(menu, false);
      const active = [...html.matchAll(/class="active" data-act="depot(\d)"/g)];
      expect(active.map((m) => +m[1])).toEqual([d]);
    }
  });

  it("кнопка старту вимкнена, якщо кузов порожній", () => {
    const menu = new MenuState();
    menu.slots.fill(-1);
    const html = menuHtml(menu, false);
    expect(html).toContain(
      'data-act="start" class="primary" disabled>Додай вантаж',
    );
  });
});

describe("фіксований крок", () => {
  it("виконує стільки кроків, скільки вміщається, і зберігає залишок", () => {
    const clock = new FixedStepClock(0.1);
    const step = vi.fn(() => false);
    clock.advance(0.25, step);
    expect(step).toHaveBeenCalledTimes(2);
    clock.advance(0.06, step);
    expect(step).toHaveBeenCalledTimes(3);
  });

  it("зупиняється й відкидає залишок, якщо крок попросив", () => {
    const clock = new FixedStepClock(0.1);
    const step = vi.fn(() => true);
    clock.advance(0.55, step);
    expect(step).toHaveBeenCalledTimes(1);
    expect(clock.accumulator).toBe(0);
  });

  it("довгий кадр обрізається, від'ємний — нуль", () => {
    expect(frameSeconds(5000, 0)).toBe(0.16);
    expect(frameSeconds(0, 10)).toBe(0);
    expect(frameSeconds(1016, 1000)).toBeCloseTo(0.016);
  });
});

describe("клавіатура", () => {
  it("дія спрацьовує на першому натисканні, а не на повторі", () => {
    const onAction = vi.fn();
    const input = createKeyState(onAction);
    input.press("KeyW");
    input.press("KeyW", true);
    input.press("ArrowUp"); // друга клавіша тієї ж дії
    expect(onAction.mock.calls).toEqual([["throttle"]]);
    expect(input.held("throttle")).toBe(true);
    input.release("KeyW");
    expect(input.held("throttle")).toBe(true);
    input.release("ArrowUp");
    expect(input.held("throttle")).toBe(false);
  });

  it("протилежна клавіша відпускає попередню", () => {
    const input = createKeyState(() => {});
    input.press("KeyA");
    input.press("KeyD");
    expect(input.held("left")).toBe(false);
    expect(input.held("right")).toBe(true);
  });

  it("невідомі клавіші ігноруються, clear відпускає все", () => {
    const onAction = vi.fn();
    const input = createKeyState(onAction);
    input.press("KeyQ");
    expect(onAction).not.toHaveBeenCalled();
    input.press("Space");
    input.clear();
    expect(input.held("hand")).toBe(false);
  });
});

describe("тексти HUD", () => {
  it("курс за компасом", () => {
    expect(compassHeading(0)).toBe("Пн");
    expect(compassHeading(-Math.PI / 2)).toBe("Сх");
    expect(compassHeading(Math.PI)).toBe("Пд");
    expect(compassHeading(Math.PI / 2)).toBe("Зх");
  });

  it("передача: ручник важливіший за все", () => {
    const van = {
      hand: false,
      braking: false,
      engine: true,
      gear: 1,
      low: false,
    };
    expect(gearLabel(van)).toBe("Пряма");
    expect(gearLabel({ ...van, low: true })).toBe("Понижена");
    expect(gearLabel({ ...van, gear: -1 })).toBe("Задня");
    expect(gearLabel({ ...van, engine: false })).toBe("Вимк.");
    expect(gearLabel({ ...van, braking: true })).toBe("Гальмо");
    expect(gearLabel({ ...van, hand: true, braking: true })).toBe("Ручник");
  });

  it("мета й ресурси", () => {
    expect(goalText(CHECKPOINT, 120.4)).toBe("КПП · 120 м");
    const html = resourcesHtml({ fuel: 0.5, temp: 90, battery: 50 });
    expect(html.match(/class="bad"/g)).toHaveLength(1);
    expect(html).toContain("0.5 л");
  });
});
