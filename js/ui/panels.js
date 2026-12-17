/*
 * Панелі поверх гри: пауза, евакуація, карта, огляд на КПП і підсумок рейсу.
 */
import { formatMoney } from "../game/cargo.js";
import { FINES, VAN } from "../game/config.js";
import { InspectionChoice } from "../game/checkpoint.js";
import { TripState } from "../game/states.js";
import { actionLabel } from "./input.js";
import { button, controlsHelpHtml, infoLine, kbd, percent } from "./html.js";

function pauseHtml() {
  return (
    controlsHelpHtml() +
    `<div class="buttons">${button("menu", "Завершити рейс")}${button("resume", "Продовжити", "primary")}</div>`
  );
}

function recoverHtml() {
  return (
    "<h2>Евакуація буса</h2><p>Повернення на останню безпечну ділянку дороги.</p>" +
    infoLine("Вартість", formatMoney(-FINES.evacuation.amount)) +
    '<strong id="seconds"></strong>'
  );
}

function mapHtml() {
  return (
    '<h2>Карта району</h2><canvas id="bigmap" width="650" height="920"></canvas>' +
    "<p>Світла лінія позначає трасу, пунктир веде через ліс. Блакитна стрілка показує твій напрямок. Біля припаркованого буса є жовта позначка.</p>" +
    button("map", kbd("map") + " Закрити карту")
  );
}

/** Підказка інспектора про те, що його чекає. */
function inspectionHint(trip) {
  const { load } = trip;
  if (trip.declare && load.illegal) {
    return "Заборонений товар зазначено в документах. Його виявлять одразу.";
  }
  if (load.illegal) return "Під час огляду знайдуть незадекларовані ящики.";
  return "Усі товари відповідають накладній.";
}

function inspectionHtml(trip) {
  const { load } = trip;
  const notes = {
    [InspectionChoice.PAPERS]: "Без оплати",
    [InspectionChoice.PAY]:
      formatMoney(FINES.bribe.amount) + " · успіх " + percent(trip.bribery),
    [InspectionChoice.FLEE]: formatMoney(-FINES.barrier.amount) + " · погоня",
  };
  const choices = Object.entries(notes)
    .map(([action, note]) =>
      button(
        action,
        `${kbd(action)}${actionLabel(action)}<small>${note}</small>`,
        "choice",
      ),
    )
    .join("");
  return (
    '<div class="section">КПП · Сіра зона</div><h2>Перевірка вантажу</h2>' +
    infoLine("У кузові", load.crates.length + " шт. · " + load.kg + " кг") +
    infoLine("У накладній", load.declared.length + " шт.") +
    infoLine("Заборонений товар", load.illegal + " шт.") +
    infoLine("Імовірність огляду", percent(trip.risk)) +
    `<p>${inspectionHint(trip)}</p>` +
    choices
  );
}

function resultHtml(trip) {
  const { result, van } = trip;
  const costs = trip.ledger
    .byReason()
    .map(([reason, sum]) => infoLine(reason, formatMoney(-sum)))
    .join("");
  return (
    `<div class="section">${result.success ? "Доставку прийнято" : "Доставку зірвано"}</div>` +
    `<h2>${result.title}</h2>` +
    infoLine("Відстань", Math.round(van.travel) + " м") +
    infoLine("Пальне витрачено", (VAN.fuel - van.fuel).toFixed(2) + " л") +
    infoLine("Оплата", formatMoney(result.gross)) +
    costs +
    `<div class="net ${result.net < 0 ? "bad" : ""}">${formatMoney(result.net)}</div>` +
    `<div class="buttons">${button("retry", "Повторити рейс", "primary")}${button("menu", "Обрати інший склад")}</div>`
  );
}

const PANELS = {
  [TripState.PAUSE]: pauseHtml,
  [TripState.RECOVER]: recoverHtml,
  [TripState.MAP]: mapHtml,
  [TripState.INSPECTION]: inspectionHtml,
  [TripState.RESULT]: resultHtml,
};

/** Розмітка панелі для поточного стану рейсу. */
export function panelHtml(trip) {
  const state = trip.state;
  const html = PANELS[state]?.(trip) ?? "";
  return `<div class="sheet"><article class="panel ${state === TripState.PAUSE ? "wide" : ""}">${html}</article></div>`;
}
