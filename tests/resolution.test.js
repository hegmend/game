/*
 * Адаптивна роздільність: знижує її, коли кадри повільні, і повертає, коли швидкі.
 */
import { describe, expect, it } from "vitest";
import { ResolutionScaler } from "../js/render/resolution.js";

const fakeRenderer = () => ({
  ratio: 0,
  setPixelRatio(r) {
    this.ratio = r;
  },
});
const frames = (scaler, seconds, dt) => {
  for (let t = 0; t < seconds; t += dt) scaler.update(dt);
};

describe("адаптивна роздільність", () => {
  it("стартує з максимуму екрана (але не більше ×2)", () => {
    const renderer = fakeRenderer();
    new ResolutionScaler(renderer, 2);
    expect(renderer.ratio).toBe(2);
  });

  it("при повільних кадрах знижує крок за кроком до ×1", () => {
    const renderer = fakeRenderer();
    const scaler = new ResolutionScaler(renderer, 2);
    frames(scaler, 2.1, 1 / 30);
    expect(renderer.ratio).toBe(1.75);
    frames(scaler, 20, 1 / 30);
    expect(renderer.ratio).toBe(1);
  });

  it("підвищує знову, коли запас з'явився, але не одразу після зниження", () => {
    const renderer = fakeRenderer();
    const scaler = new ResolutionScaler(renderer, 2);
    frames(scaler, 2.1, 1 / 30);
    expect(renderer.ratio).toBe(1.75);
    frames(scaler, 4, 1 / 60);
    expect(renderer.ratio).toBe(1.75); // ще тримаємо після зниження
    frames(scaler, 12, 1 / 60);
    expect(renderer.ratio).toBe(2);
  });

  it("на звичайному екрані (×1) нічого не робить; довгі кадри-викиди ігнорує", () => {
    const renderer = fakeRenderer();
    const scaler = new ResolutionScaler(renderer, 1);
    frames(scaler, 10, 1 / 20);
    expect(renderer.ratio).toBe(1);
    const hiDpi = fakeRenderer();
    const other = new ResolutionScaler(hiDpi, 2);
    frames(other, 10, 0.16); // вкладка у фоні
    expect(hiDpi.ratio).toBe(2);
  });
});
