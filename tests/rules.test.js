/*
 * Чисті правила гри: математика, вантаж, карта, КПП, журнал витрат.
 */
import { describe, expect, it } from "vitest";
import { clamp, seededRandom, smoothstep } from "../js/game/utils.js";
import {
  computeInertia,
  computeLoad,
  formatMoney,
  GOODS,
} from "../js/game/cargo.js";
import {
  CHECKPOINT,
  DEPOTS,
  MUD_PATCHES,
  mudAmount,
  nearestRoadPoint,
  pointOnRoad,
  ROADS,
  surfaceAt,
  UNLOAD_POINT,
} from "../js/game/map.js";
import {
  bribeChance,
  canUnload,
  crossedCheckpointLine,
  deliveryTitle,
  Gate,
  hiddenCrates,
  inInspectionZone,
  inspectionRisk,
  isBypassCrossing,
  isRammingBarrier,
  resolveInspection,
} from "../js/game/checkpoint.js";
import { Ledger } from "../js/game/ledger.js";
import { FINES, INSPECTION } from "../js/game/config.js";

const LEGAL = 0; // Соління
const ILLEGAL = 3; // Нелегальні ліки
const HEAVY_ILLEGAL = 4; // Тіньові зливки
const depot0 = DEPOTS[0];

describe("utils", () => {
  it("clamp обмежує значення", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.3, 0, 1)).toBe(0.3);
  });

  it("smoothstep: 0 до краю, 1 після, 0.5 посередині", () => {
    expect(smoothstep(0, 10, -1)).toBe(0);
    expect(smoothstep(0, 10, 11)).toBe(1);
    expect(smoothstep(0, 10, 5)).toBe(0.5);
  });

  it("seededRandom детермінований і в межах [0, 1)", () => {
    const a = seededRandom(123);
    const b = seededRandom(123);
    const values = Array.from({ length: 1000 }, () => a());
    expect(values).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
  });
});

describe("вантаж", () => {
  it("рахує масу, ціну й кількість легальних/заборонених ящиків", () => {
    const load = computeLoad([LEGAL, ILLEGAL, -1, -1, -1, -1], depot0);
    expect(load.kg).toBe(GOODS[LEGAL].kg + GOODS[ILLEGAL].kg);
    expect(load.price).toBe(GOODS[LEGAL].price + GOODS[ILLEGAL].price);
    expect(load.legal).toBe(1);
    expect(load.illegal).toBe(1);
    expect(load.crates.map((c) => c.slot)).toEqual([0, 1]);
  });

  it("ціна множиться на ставку бази", () => {
    const load = computeLoad([LEGAL], DEPOTS[2]);
    expect(load.price).toBe(Math.round(GOODS[LEGAL].price * DEPOTS[2].rate));
  });

  it("заборонений товар у накладній лише якщо його вказали", () => {
    const slots = [LEGAL, ILLEGAL];
    expect(computeLoad(slots, depot0, true).declared).toEqual([LEGAL, ILLEGAL]);
    expect(computeLoad(slots, depot0, false).declared).toEqual([LEGAL]);
  });

  it("важкий ящик праворуч зсуває центр мас праворуч і назад", () => {
    const right = computeLoad([-1, HEAVY_ILLEGAL], depot0);
    const left = computeLoad([HEAVY_ILLEGAL, -1], depot0);
    expect(right.com.x).toBeGreaterThan(0);
    expect(left.com.x).toBeCloseTo(-right.com.x, 12);
    const back = computeLoad([-1, -1, -1, -1, HEAVY_ILLEGAL, -1], depot0);
    expect(back.com.z).toBeGreaterThan(right.com.z);
  });

  it("порожній кузов — центр мас у нулі, інерція лише фургона", () => {
    const empty = computeLoad([-1, -1], depot0);
    expect(empty.kg).toBe(0);
    expect(empty.com).toEqual({ x: 0, y: 0, z: 0 });
    const [ix, iy, iz] = computeInertia(empty);
    expect(ix).toBeGreaterThan(0);
    expect(iy).toBeGreaterThan(0);
    expect(iz).toBeGreaterThan(0);
    const loaded = computeInertia(computeLoad([HEAVY_ILLEGAL], depot0));
    expect(loaded[1]).toBeGreaterThan(iy);
  });

  it("formatMoney", () => {
    expect(formatMoney(120)).toBe("$120");
    expect(formatMoney(-220)).toBe("-$220");
    expect(formatMoney(99.6)).toBe("$100");
  });
});

describe("карта", () => {
  it("точка на дорозі має відстань 0 до найближчої дороги", () => {
    for (const road of ROADS) {
      const mid = pointOnRoad(road, road.length / 2);
      const nearest = nearestRoadPoint(mid.x, mid.z, road);
      expect(nearest.d).toBeCloseTo(0, 9);
      expect(nearest.s).toBeCloseTo(road.length / 2, 6);
    }
  });

  it("КПП і розвантаження лежать на трасі", () => {
    expect(nearestRoadPoint(...CHECKPOINT).id).toBe("highway");
    expect(nearestRoadPoint(...UNLOAD_POINT).d).toBeCloseTo(0, 9);
  });

  it("центр калюжі — багнюка, далеко від доріг — трава", () => {
    const [mx, mz] = MUD_PATCHES[0];
    expect(mudAmount(mx, mz)).toBe(1);
    expect(surfaceAt(mx, mz)).toBe("mud");
    expect(surfaceAt(300, 0)).toBe("grass");
  });

  it("покриття на базах залежить від бази", () => {
    expect(DEPOTS.map((d) => surfaceAt(d.x, d.z))).toEqual([
      "asphalt",
      "gravel",
      "concrete",
    ]);
  });

  it("траса асфальтова, лісова дорога — гравій", () => {
    const highway = pointOnRoad(ROADS[0], 100);
    expect(surfaceAt(highway.x, highway.z)).toBe("asphalt");
    const forest = pointOnRoad(ROADS[1], 30);
    expect(surfaceAt(forest.x, forest.z)).toBe("gravel");
  });
});

describe("КПП", () => {
  const load = (slots, declare = true) => computeLoad(slots, depot0, declare);
  const always = () => 0; // «випадковість» завжди найменша
  const never = () => 0.999;

  it("ризик огляду росте з розшуком і забороненим вантажем, падає з легальним", () => {
    const base = inspectionRisk(0.2, 0, load([ILLEGAL]));
    expect(inspectionRisk(0.2, 1, load([ILLEGAL]))).toBeGreaterThan(base);
    expect(inspectionRisk(0.2, 0, load([ILLEGAL, ILLEGAL]))).toBeGreaterThan(
      base,
    );
    expect(inspectionRisk(0.2, 0, load([ILLEGAL, LEGAL]))).toBeLessThan(base);
  });

  it("ризик і шанс хабаря не виходять за межі з config", () => {
    const { risk, bribe } = INSPECTION;
    expect(inspectionRisk(0, 0, load([LEGAL, LEGAL, LEGAL]))).toBe(risk.min);
    expect(inspectionRisk(1, 1, load([ILLEGAL, ILLEGAL]))).toBe(risk.max);
    expect(bribeChance(0, 0)).toBe(bribe.base);
    expect(bribeChance(1, 1)).toBe(bribe.min);
  });

  it("документи з легальним вантажем — проїзд без витрат і без кидка кубика", () => {
    let calls = 0;
    const outcome = resolveInspection("papers", {
      load: load([LEGAL]),
      risk: 0.5,
      bribery: 0.5,
      random: () => (calls++, 0),
    });
    expect(outcome).toEqual({ fines: [], gate: Gate.CLEAR });
    expect(calls).toBe(0);
  });

  it("задекларований заборонений товар конфіскують завжди", () => {
    const outcome = resolveInspection("papers", {
      load: load([ILLEGAL], true),
      risk: 0,
      bribery: 0,
      random: never,
    });
    expect(outcome.failure).toBe("Вантаж заборонено до ввезення");
    expect(outcome.fines).toEqual([FINES.confiscation]);
  });

  it("прихований товар знаходять із імовірністю risk", () => {
    const hidden = load([LEGAL, ILLEGAL], false);
    expect(hiddenCrates(hidden)).toBe(1);
    const args = { load: hidden, risk: 0.3, bribery: 0 };
    expect(
      resolveInspection("papers", { ...args, random: () => 0.29 }).failure,
    ).toBe("Виявлено прихований вантаж");
    expect(
      resolveInspection("papers", { ...args, random: () => 0.3 }).gate,
    ).toBe(Gate.CLEAR);
  });

  it("хабар: успіх відкриває шлагбаум, відмова — два штрафи й провал", () => {
    const args = { load: load([ILLEGAL]), risk: 1, bribery: 0.6 };
    expect(resolveInspection("pay", { ...args, random: always })).toEqual({
      fines: [FINES.bribe],
      gate: Gate.CLEAR,
    });
    const refused = resolveInspection("pay", { ...args, random: never });
    expect(refused.fines).toEqual([FINES.bribe, FINES.bribeRefused]);
    expect(refused.failure).toBeTruthy();
  });

  it("прорив ламає шлагбаум; невідома дія нічого не робить", () => {
    const args = { load: load([LEGAL]), risk: 0, bribery: 0, random: always };
    expect(resolveInspection("flee", args).gate).toBe(Gate.BROKEN);
    expect(resolveInspection("horn", args)).toBeNull();
  });

  it("зона огляду: лише повільно й прямо перед шлагбаумом", () => {
    const [x, z] = CHECKPOINT;
    expect(inInspectionZone(x, z + 5, 2)).toBe(true);
    expect(inInspectionZone(x, z + 5, 10)).toBe(false); // занадто швидко
    expect(inInspectionZone(x + 8, z + 5, 2)).toBe(false); // збоку
    expect(inInspectionZone(x, z - 1, 2)).toBe(false); // уже проїхав
  });

  it("таран: швидко на північ біля самого шлагбаума", () => {
    const [x, z] = CHECKPOINT;
    expect(isRammingBarrier(x, z + 2, -10)).toBe(true);
    expect(isRammingBarrier(x, z + 2, -2)).toBe(false);
    expect(isRammingBarrier(x, z + 10, -10)).toBe(false);
  });

  it("перетин лінії КПП і об'їзд", () => {
    const z = CHECKPOINT[1];
    expect(crossedCheckpointLine(z + 0.1, z - 0.1)).toBe(true);
    expect(crossedCheckpointLine(z - 0.1, z - 0.2)).toBe(false);
    expect(isBypassCrossing(-100)).toBe(true);
    expect(isBypassCrossing(CHECKPOINT[0])).toBe(false);
  });

  it("розвантаження: у колі, повільно, на колесах", () => {
    const [x, z] = UNLOAD_POINT;
    expect(canUnload(x, z, 1, 1)).toBe(true);
    expect(canUnload(x, z, 5, 1)).toBe(false);
    expect(canUnload(x, z, 1, 0.2)).toBe(false);
    expect(canUnload(x + 20, z, 1, 1)).toBe(false);
  });

  it("заголовок доставки залежить від того, як пройдено КПП", () => {
    expect(deliveryTitle(Gate.CLEAR)).toBe("Рейс завершено");
    expect(deliveryTitle(Gate.BROKEN)).toBe("Доставлено після прориву");
    expect(deliveryTitle(Gate.CLOSED)).toBe("Доставлено в обхід КПП");
  });
});

describe("журнал витрат", () => {
  it("сумує й групує за причиною в порядку появи", () => {
    const ledger = new Ledger();
    ledger.charge(FINES.bribe);
    ledger.charge(FINES.damage, 30);
    ledger.charge("Пошкодження", 12);
    expect(ledger.total).toBe(160 + 30 + 12);
    expect(ledger.byReason()).toEqual([
      ["Хабар", 160],
      ["Пошкодження", 42],
    ]);
  });
});
