/*
 * Фіксований крок симуляції: кадри бувають різної тривалості, а фізика
 * завжди рахується однаковими кроками FIXED_STEP. Залишок часу накопичується
 * до наступного кадру.
 */

/** Найдовший кадр, який ще враховуємо (після згорнутої вкладки не «доганяємо» хвилини). */
export const MAX_FRAME_TIME = 0.16;

export class FixedStepClock {
  constructor(step) {
    this.step = step;
    this.accumulator = 0;
  }

  reset() {
    this.accumulator = 0;
  }

  /**
   * Додати час кадру й виконати потрібну кількість кроків.
   * `stepOnce()` повертає true, якщо після кроку треба зупинитися
   * (наприклад, змінився стан гри) — тоді залишок часу відкидається.
   */
  advance(frameTime, stepOnce) {
    for (this.accumulator += frameTime; this.accumulator >= this.step;) {
      const stop = stepOnce();
      this.accumulator -= this.step;
      if (stop) {
        this.accumulator = 0;
        return;
      }
    }
  }
}

/** Тривалість кадру в секундах між двома мітками requestAnimationFrame (мс). */
export function frameSeconds(now, last) {
  return Math.max(0, Math.min(MAX_FRAME_TIME, (now - last) / 1e3));
}
