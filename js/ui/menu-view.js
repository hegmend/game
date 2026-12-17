/*
 * Головне меню: вибір бази, розкладка кузова, накладна, водій, довідка.
 * menuHtml() лише будує розмітку зі стану MenuState (js/app/menu.js).
 */
import { DEPOTS } from "../game/map.js";
import { DRIVERS } from "../game/walk.js";
import { formatMoney, GOODS, MAX_CARGO_KG } from "../game/cargo.js";
import { button, controlsHelpHtml, ICONS, kbd } from "./html.js";

/** Широкий пробіл між іконкою й текстом (так задумано в макеті). */
const WIDE = "\u3000";

function slotButton(sku, index, openSlot) {
  const good = GOODS[sku];
  const label = good
    ? good.kg + " кг" + (good.legal ? "" : ' <span class="bad">· ризик</span>')
    : "Додати ящик";
  return button(
    "slot" + index,
    `<span class="boxicon" style="color:${good?.color || "#7794a8"}">${good ? ICONS.crate : "＋"}</span>` +
      `<span>${good?.name || "Вільно"}<small>${label}</small></span>`,
    (index === openSlot ? "active " : "") + "slot",
  );
}

/** Вікно вибору товару для місця `slot`. */
function goodsPickerHtml(slot, depot) {
  const goods = GOODS.map((good, i) =>
    button(
      "sku" + i,
      `<span style="color:${good.color}">${ICONS.crate}</span>` +
        `<span>${good.name}<small>${good.legal ? "Легальний товар" : "Заборонений товар"}</small></span>` +
        `<em>${good.kg} кг</em><b>${formatMoney(good.price * depot.rate)}</b>`,
      "pick",
    ),
  ).join("");
  return (
    '<div class="sheet"><article class="panel">' +
    `<div class="section">Місце ${slot + 1} · ${slot % 2 ? "праворуч" : "ліворуч"}</div>` +
    `<h2>Обери вантаж</h2>${goods}` +
    `<div class="buttons">${button("sku-1", "Звільнити місце")}${button("close", "Скасувати")}</div>` +
    "</article></div>"
  );
}

function helpSheetHtml() {
  return (
    '<div class="sheet"><article class="panel wide">' +
    controlsHelpHtml() +
    button("close", "Назад", "primary") +
    "</article></div>"
  );
}

/** Зміщення центру мас уліво/вправо, як його бачить гравець. */
function balanceText(com) {
  if (Math.abs(com.x) < 0.005) return "по центру";
  const side = com.x < 0 ? "ліворуч" : "праворуч";
  return Math.round(Math.abs(com.x) * 100) + " см " + side;
}

function declarationHtml(load, declareIllegal) {
  if (load.illegal) {
    return button(
      "declare",
      `<i class="tick">${declareIllegal ? "✓" : ""}</i> Вказати заборонений товар у накладній`,
      "check",
    );
  }
  const text = load.legal
    ? "✓" + WIDE + "Легальний вантаж у накладній"
    : "Накладна порожня";
  return `<div class="check legal">${text}</div>`;
}

function startButtonHtml(load, canStart) {
  const label = canStart
    ? "Почати рейс"
    : load.kg
      ? "Перевантаження"
      : "Додай вантаж";
  return `<button data-act="start" class="primary" ${canStart ? "" : "disabled"}>${label}</button>`;
}

/**
 * Розмітка меню.
 * @param menu       MenuState
 * @param cargoView  зараз показано кузов (а не бус цілком)
 */
export function menuHtml(menu, cargoView) {
  const { depot, slots, declareIllegal, slot: openSlot } = menu;
  const load = menu.load;
  const canStart = menu.canStart;

  const tabs = DEPOTS.map((tab, i) =>
    button(
      "depot" + i,
      ICONS.depots[i] + tab.short,
      tab === depot ? "active" : "",
    ),
  ).join("");
  const slotsHtml = slots
    .map((sku, i) => slotButton(sku, i, openSlot))
    .join("");

  let sheet = "";
  if (openSlot >= 0) sheet = goodsPickerHtml(openSlot, depot);
  if (menu.showHelp) sheet = helpSheetHtml();

  return (
    '<div class="shade"></div><div class="menu">' +
    `<div class="wordmark"><div class="brand">${ICONS.moon} СІРА ЗОНА</div><h1>НІЧНИЙ РЕЙС</h1></div>` +
    `<div class="section">Склад відправлення</div><div class="tabs">${tabs}</div>` +
    `<div class="description"><b>${depot.name}</b><strong>×${depot.rate.toFixed(2).replace(".", ",")}</strong><small>${depot.desc}</small></div>` +
    `<div class="section row"><span>Кузов · ${load.crates.length} із 6</span>` +
    `<span class="${load.kg > MAX_CARGO_KG ? "bad" : ""}">${load.kg} / ${MAX_CARGO_KG} кг</span></div>` +
    `<div class="slots">${slotsHtml}</div>` +
    `<div class="balance">Зміщення центру мас · ${balanceText(load.com)}</div>` +
    declarationHtml(load, declareIllegal) +
    `<div class="total"><div><small>Оплата за доставку</small><b>${formatMoney(load.price)}</b></div>` +
    startButtonHtml(load, canStart) +
    "</div></div>" +
    button("help", "?" + WIDE + "Керування", "help") +
    '<div class="destination"><div class="select-driver">' +
    button("prev", "‹", "prev") +
    `<span><small>Водій</small><b>${DRIVERS[menu.driverId].name}</b></span>` +
    button("next", "›", "next") +
    "</div>" +
    button(
      "preview",
      kbd("view") + (cargoView ? "Оглянути бус" : "Оглянути кузов"),
      "preview",
    ) +
    "</div>" +
    sheet
  );
}
