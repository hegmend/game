/*
 * Журнал витрат рейсу: штрафи, хабарі, евакуації. Порядок записів
 * зберігається, щоб підсумок рейсу показував причини в порядку появи.
 */

export class Ledger {
  constructor() {
    /** Записи у форматі [причина, сума]. */
    this.entries = [];
  }

  /** Записати витрату. `fine` — запис із config.FINES або будь-яка причина-рядок. */
  charge(fine, amount = fine.amount) {
    const reason = typeof fine === "string" ? fine : fine.reason;
    this.entries.push([reason, amount]);
  }

  /** Сума всіх витрат. */
  get total() {
    return this.entries.reduce((sum, [, amount]) => sum + amount, 0);
  }

  /** Витрати, згруповані за причиною: [[причина, сума], ...] у порядку першої появи. */
  byReason() {
    const sums = new Map();
    for (const [reason, amount] of this.entries)
      sums.set(reason, (sums.get(reason) ?? 0) + amount);
    return [...sums];
  }
}
