/*
 * Будівельні блоки HTML для інтерфейсу: кнопки, рядки, клавіші, іконки, довідка.
 */
import { actionLabel, CONTROLS, keyLabel } from "./input.js";
import { FINES } from "../game/config.js";
import { formatMoney } from "../game/cargo.js";

/** Підпис клавіші дії, напр. <kbd>W / ↑</kbd>. */
export const kbd = (action) => `<kbd>${keyLabel(action)}</kbd>`;

/** Кнопка, що при натисканні передає `action` у Game.onAction. */
export const button = (action, html, className = "") =>
  `<button class="${className}" data-act="${action}">${html}</button>`;

/** Рядок «назва — значення» на панелях. */
export const infoLine = (label, value) =>
  `<div class="line"><span>${label}</span><b>${value}</b></div>`;

export const percent = (fraction) => Math.round(fraction * 100) + "%";

const icon = (path) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;

export const ICONS = Object.freeze({
  depots: [
    icon("M7 21 10 3m7 18-3-18M12 6v2m0 4v3m0 4v2M3 21 7 3m14 18L17 3"),
    icon("m9 3-5 8h2l-4 6h14l-4-6h2zM9 17v4m9-15 4 7h-2l3 5h-6"),
    icon("M3 21V4h4l1 9 6-5v5l7-5v13H3zm4-4h1m4 0h1m4 0h1"),
  ],
  crate: icon("m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7 5l9 5"),
  fuel: icon(
    "M2 21h13M4 21V3h9v18M5 10h7m1 4h3v3a2 2 0 0 0 4 0V9l-4-5m2 3v4h2",
  ),
  temp: icon("M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zm7-8h3m-3 4h2M12 12v6"),
  battery: icon("M2 7h18v12H2zM5 7V4h2v3m8 0V4h2v3m-3 6h3M5 13h4m-2-2v4"),
  moon: icon("M20 15A9 9 0 0 1 9 3a9.2 9.2 0 1 0 11 12Z"),
});

/** Довідка з керування (у меню й на паузі). */
export function controlsHelpHtml() {
  const keys = Object.keys(CONTROLS)
    .map((action) => `<div>${kbd(action)} ${actionLabel(action)}</div>`)
    .join("");
  return (
    `<h2>Керування</h2><div class="keys">${keys}</div>` +
    `<p>Щоб зупинитися, тримай ${kbd("reverse")}. Для заднього ходу відпусти клавішу й натисни її ще раз після зупинки.</p>` +
    "<p>Пішки затисни ліву кнопку миші, щоб оглянутися. Коліщатко змінює відстань камери. Сідай у бус поруч із ним. Виходити можна після зупинки.</p>" +
    "<p>На півночі зупинись у зеленому колі. На трасі пригальмуй перед шлагбаумом до 18 км/год. Об’їзна проходить західним лісом. У багнюці тримай понижену передачу.</p>" +
    `<p>Щоб перечекати патруль, зупинись за межами дороги, вимкни світло й двигун. Евакуація триває 4 секунди й коштує ${formatMoney(FINES.evacuation.amount)}.</p>`
  );
}
