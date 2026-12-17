/*
 * Адаптивна роздільність: на екранах із масштабом 150–200 % малюємо в рідній
 * роздільності (до ×2), а якщо кадрів стає замало — поступово знижуємо до ×1.
 * Коли запас продуктивності з'являється знову, роздільність повертається.
 */

/** Оцінюємо продуктивність за таким проміжком, с. */
const WINDOW = 2;
/** Повільніше за це (середній кадр, с) — знизити роздільність (~48 FPS). */
const SLOW_FRAME = 1 / 48;
/** Швидше за це — можна підвищити (~57 FPS, з запасом до 60 Гц). */
const FAST_FRAME = 1 / 57;
/** Після зниження не підвищувати щонайменше стільки секунд (щоб не «стрибало»). */
const HOLD_AFTER_DROP = 10;
const STEP = 0.25;
/** Кадри, довші за це, нетипові (вкладка була прихована, пауза GC) — ігноруємо. */
const OUTLIER = 0.1;

export class ResolutionScaler {
  constructor(renderer, maxRatio = Math.min(2, window.devicePixelRatio || 1)) {
    this.renderer = renderer;
    this.max = maxRatio;
    this.min = Math.min(1, maxRatio);
    this.ratio = this.max;
    this.time = 0;
    this.frames = 0;
    this.hold = 0;
    renderer.setPixelRatio(this.ratio);
  }

  /** Викликати щокадру з тривалістю кадру в секундах. */
  update(dt) {
    if (this.max === this.min || dt <= 0 || dt > OUTLIER) return;
    this.time += dt;
    this.frames++;
    this.hold = Math.max(0, this.hold - dt);
    if (this.time < WINDOW) return;
    const average = this.time / this.frames;
    this.time = 0;
    this.frames = 0;
    if (average > SLOW_FRAME && this.ratio > this.min) {
      this.set(Math.max(this.min, this.ratio - STEP));
      this.hold = HOLD_AFTER_DROP;
    } else if (average < FAST_FRAME && this.ratio < this.max && !this.hold) {
      this.set(Math.min(this.max, this.ratio + STEP));
    }
  }

  set(ratio) {
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
  }
}
