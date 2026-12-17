/*
 * Тексти HUD: передача, курс, статус патруля, підказки, показники буса.
 * Чисті функції (стан гри → рядок), тож їх зручно тестувати без браузера.
 */
import { CHECKPOINT, SURFACES, UNLOAD_POINT } from "../game/map.js";
import { formatMoney } from "../game/cargo.js";
import { FINES, TRIP, VAN } from "../game/config.js";
import { PatrolMode } from "../game/patrol.js";
import { ICONS, kbd, percent } from "./html.js";

const COMPASS = ["Пн", "Пн-Сх", "Сх", "Пд-Сх", "Пд", "Пд-Зх", "Зх", "Пн-Зх"];
const BEAMS = ["Без фар", "Ближні", "Дальні"];
const WIDE = "\u3000";

/** Найближчий із 8 румбів компаса для кута повороту буса. */
export function compassHeading(yaw) {
  return COMPASS[(8 + Math.round((-yaw * 4) / Math.PI)) % 8];
}

/** Що показує коробка передач. */
export function gearLabel(van) {
  if (van.hand) return "Ручник";
  if (van.braking) return "Гальмо";
  if (!van.engine) return "Вимк.";
  if (van.gear === -1) return "Задня";
  return van.low ? "Понижена" : "Пряма";
}

/** Мета на мінікарті: «КПП · 120 м» або «Фініш · 40 м». */
export function goalText(goal, distance) {
  return (
    (goal === CHECKPOINT ? "КПП" : "Фініш") +
    " · " +
    Math.round(distance) +
    " м"
  );
}

/** Рядок під мінікартою за кермом: погоня, увага патруля, маскування або курс і покриття. */
export function driveStatusHtml(van, threat) {
  if (threat.mode === PatrolMode.PURSUIT) {
    return `<span class="bad">Переслідування · ${Math.round(threat.view?.dist || 0)} м</span>`;
  }
  if (threat.alert > 0.02) return "Увага патруля · " + percent(threat.alert);
  const view = threat.view;
  if (view?.dark && (view.offRoad || view.cover)) return "Світломаскування";
  return compassHeading(van.yaw) + " · " + SURFACES[van.surface].name;
}

/** Рядок під мінікартою пішки. */
export function walkStatusHtml(walk, threat) {
  if (threat.mode === PatrolMode.PURSUIT) {
    return '<span class="bad">Погоня за бусом</span>';
  }
  return SURFACES[walk.floor].name + (walk.torch ? " · Ліхтарик" : "");
}

/**
 * Підказка за кермом. Важливіші стани перекривають повідомлення рейсу (trip.brief);
 * «Завести двигун» показуємо, лише коли інших повідомлень немає.
 */
export function driveNoticeHtml(trip, goal, distance) {
  const { van } = trip;
  const threat = trip.threat;
  const brief = trip.noticeTime > 0 ? trip.brief : "";
  if (van.upright < 0.42) {
    return `${kbd("recover")} Евакуація · ${TRIP.evacuationSeconds} с · ${formatMoney(-FINES.evacuation.amount)}`;
  }
  if (van.cooldown) return `Перегрів · зачекай до ${VAN.restartTemp} °C`;
  if (threat.mode === PatrolMode.PURSUIT && threat.intercept > 0.2) {
    return "Перехоплення · набери швидкість";
  }
  if (goal === UNLOAD_POINT && distance < 14) return "Зупинись у зеленому колі";
  if (goal === CHECKPOINT && distance < 47) {
    return "КПП · знизь швидкість до 18 км/год";
  }
  if (van.surface === "mud" && !van.low)
    return kbd("low") + " Утримуй понижену";
  if (!van.engine && !brief) return kbd("ignition") + " Завести двигун";
  return brief;
}

/** Спідометр, передача й підказки клавіш. */
export function meterHtml(van) {
  const exitHint =
    van.speed < TRIP.exit.maxSpeed
      ? `<div class="assist">${kbd("board")} Вийти з буса</div>`
      : "";
  return (
    `<div class="reading">${Math.round(van.speed * 3.6)}<small>км/год</small> <strong>${gearLabel(van)}</strong></div>` +
    `<div class="assist">${kbd("ignition")} Двигун${WIDE}${kbd("lights")} ${BEAMS[van.beam]}${WIDE}${kbd("view")} Камера</div>` +
    exitHint
  );
}

/** Пальне, температура, заряд; червоним — якщо критично. */
export function resourcesHtml(van) {
  return [
    [ICONS.fuel, van.fuel.toFixed(1) + " л", van.fuel < 1],
    [ICONS.temp, Math.round(van.temp) + " °C", van.temp > 104],
    [ICONS.battery, Math.round(van.battery) + "%", van.battery < 12],
  ]
    .map(
      ([svg, text, warn]) =>
        `<span class="${warn ? "bad" : ""}">${svg}${text}</span>`,
    )
    .join("");
}

/** Гроші, які лишаться після витрат, і маса вантажу. */
export function billHtml(trip) {
  return `<b>${formatMoney(trip.load.price - trip.costs)}</b> · ${trip.load.kg} кг${WIDE}${kbd("pause")}`;
}
