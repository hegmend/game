/*
 * Правила КПП: ймовірність огляду, шанс хабаря, розв'язка вибору
 * на огляді та геометрія зони перед шлагбаумом. Тут лише чисті
 * функції без фізики й DOM, тому їх легко тестувати окремо.
 */
import { clamp } from "./utils.js";
import { CHECKPOINT, UNLOAD_POINT } from "./map.js";
import { FINES, INSPECTION, TRIP } from "./config.js";

const [CHECK_X, CHECK_Z] = CHECKPOINT;

/** Стан шлагбаума. */
export const Gate = Object.freeze({
  CLOSED: "closed",
  /** Пропустили після огляду чи хабаря. */
  CLEAR: "clear",
  /** Прорвалися силою. */
  BROKEN: "broken",
});

/** Варіанти дій на огляді (збігаються з назвами клавіш у CONTROLS). */
export const InspectionChoice = Object.freeze({
  PAPERS: "papers",
  PAY: "pay",
  FLEE: "flee",
});

/** Імовірність, що інспектор знайде прихований вантаж. */
export function inspectionRisk(depotRisk, wanted, load) {
  const { risk } = INSPECTION;
  return clamp(
    depotRisk +
      risk.wanted * wanted +
      risk.illegal * load.illegal -
      risk.legal * load.legal,
    risk.min,
    risk.max,
  );
}

/** Імовірність, що інспектор візьме хабар. */
export function bribeChance(depotRisk, wanted) {
  const { bribe } = INSPECTION;
  return clamp(
    bribe.base - depotRisk * bribe.depotRisk - wanted * bribe.wanted,
    bribe.min,
    bribe.max,
  );
}

/** Скільки ящиків не вказано в накладній. */
export function hiddenCrates(load) {
  return load.crates.filter((crate) => !load.declared.includes(crate.sku))
    .length;
}

/**
 * Розв'язка вибору на огляді.
 * Повертає { fines, gate } якщо проїзд відкрито, або { fines, failure } якщо рейс зірвано.
 * `random` викликається лише тоді, коли результат справді випадковий.
 */
export function resolveInspection(choice, { load, risk, bribery, random }) {
  if (choice === InspectionChoice.PAPERS) {
    const hidden = hiddenCrates(load);
    if (load.illegal && (!hidden || random() < risk)) {
      return {
        fines: [FINES.confiscation],
        failure: hidden
          ? "Виявлено прихований вантаж"
          : "Вантаж заборонено до ввезення",
      };
    }
    return { fines: [], gate: Gate.CLEAR };
  }
  if (choice === InspectionChoice.PAY) {
    if (random() < bribery) return { fines: [FINES.bribe], gate: Gate.CLEAR };
    return {
      fines: [FINES.bribe, FINES.bribeRefused],
      failure: "Інспектор викликав старшого зміни",
    };
  }
  if (choice === InspectionChoice.FLEE) return { fines: [], gate: Gate.BROKEN };
  return null;
}

/** Бус повільно під'їхав до шлагбаума: час зупинити його на огляд. */
export function inInspectionZone(x, z, speed) {
  const { zone } = INSPECTION;
  return (
    z > CHECK_Z &&
    z < CHECK_Z + zone.depth &&
    Math.abs(x - CHECK_X) < zone.halfWidth &&
    speed < zone.maxSpeed
  );
}

/** Бус влетів у шлагбаум на швидкості (рух на північ — це від'ємний z). */
export function isRammingBarrier(x, prevZ, velocityZ) {
  const { ram } = INSPECTION;
  return (
    Math.abs(x - CHECK_X) < ram.halfWidth &&
    prevZ > CHECK_Z &&
    prevZ < CHECK_Z + ram.depth &&
    velocityZ < -ram.minSpeed
  );
}

/** За цей крок бус перетнув лінію КПП із півдня на північ. */
export function crossedCheckpointLine(prevZ, z) {
  return prevZ >= CHECK_Z && z < CHECK_Z;
}

/** Перетин лінії КПП так далеко на захід, що це вже об'їзд. */
export function isBypassCrossing(x) {
  return x < INSPECTION.bypassMaxX;
}

/** Бус їде об'їзною дорогою (поки ще південніше за КПП). */
export function onBypassRoute(x, z) {
  const { bypassRoute } = INSPECTION;
  return x < bypassRoute.maxX && z < bypassRoute.maxZ;
}

/** Бус стоїть у зеленому колі розвантаження. */
export function canUnload(x, z, speed, upright) {
  const { unload } = TRIP;
  return (
    Math.hypot(x - UNLOAD_POINT[0], z - UNLOAD_POINT[1]) < unload.radius &&
    speed < unload.maxSpeed &&
    upright > unload.minUpright
  );
}

/** Заголовок успішного рейсу залежно від того, як пройдено КПП. */
export function deliveryTitle(gate) {
  if (gate === Gate.BROKEN) return "Доставлено після прориву";
  if (gate === Gate.CLEAR) return "Рейс завершено";
  return "Доставлено в обхід КПП";
}
