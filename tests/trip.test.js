/*
 * Поведінка рейсу як кінцевого автомата: переходи станів, дії гравця, витрати.
 * Фізика справжня (cannon-es у Node), тому це інтеграційні тести.
 */
import { describe, expect, it } from "vitest";
import { createTrip, keys, run } from "./helpers.js";
import { CHECKPOINT, UNLOAD_POINT } from "../js/game/map.js";
import { TripState } from "../js/game/states.js";
import { Gate } from "../js/game/checkpoint.js";
import { PatrolMode } from "../js/game/patrol.js";
import { FINES, TRIP, VAN } from "../js/game/config.js";

/** Рейс, у якому гравець уже сів за кермо. */
function driving(options) {
  const trip = createTrip(options);
  trip.action("board");
  return trip;
}

/** Поставити бус перед шлагбаумом і дати йому зупинитися на огляд. */
function atCheckpoint(options) {
  const trip = driving(options);
  trip.van.spawn({ x: CHECKPOINT[0], z: CHECKPOINT[1] + 9, yaw: 0 });
  run(trip, 0.5);
  return trip;
}

describe("рейс", () => {
  it("починається пішки біля буса з заглушеним двигуном", () => {
    const trip = createTrip();
    expect(trip.state).toBe(TripState.WALK);
    expect(trip.walking).toBe(true);
    expect(trip.van.engine).toBe(false);
    expect(trip.walk.canBoard).toBe(true);
    expect(trip.costs).toBe(0);
  });

  it("перша посадка заводить двигун і вмикає фари", () => {
    const trip = driving();
    expect(trip.state).toBe(TripState.DRIVE);
    expect(trip.van.engine).toBe(true);
    expect(trip.van.lights).toBe(1);
    expect(trip.goal).toBe(CHECKPOINT);
  });

  it("не можна завантажити більше дозволеного", () => {
    expect(() => createTrip({ slots: [4, 4, 4, 4, -1, -1] })).toThrow();
    expect(() => createTrip({ slots: [-1, -1] })).toThrow();
  });

  it("газ розганяє бус і витрачає пальне", () => {
    const trip = driving();
    run(trip, 3, keys("throttle"));
    expect(trip.van.speed).toBeGreaterThan(5);
    expect(trip.van.fuel).toBeLessThan(VAN.fuel);
    expect(trip.van.travel).toBeGreaterThan(5);
  });

  it("вийти можна лише після зупинки", () => {
    const trip = driving();
    run(trip, 2, keys("throttle"));
    trip.action("board");
    expect(trip.state).toBe(TripState.DRIVE);
    expect(trip.brief).toBe("Зупини бус, щоб вийти");
    run(trip, 5, keys("reverse"));
    run(trip, 1);
    trip.action("board");
    expect(trip.state).toBe(TripState.WALK);
  });

  it("пауза й карта повертають у той самий режим", () => {
    const trip = driving();
    trip.action("pause");
    expect(trip.state).toBe(TripState.PAUSE);
    trip.action("pause");
    expect(trip.state).toBe(TripState.DRIVE);
    trip.action("map");
    expect(trip.state).toBe(TripState.MAP);
    trip.action("pause");
    expect(trip.state).toBe(TripState.PAUSE);
    trip.action("pause");
    expect(trip.state).toBe(TripState.MAP);
    trip.action("map");
    expect(trip.state).toBe(TripState.DRIVE);
  });

  it("на паузі симуляція стоїть", () => {
    const trip = driving();
    trip.action("pause");
    const time = trip.time;
    const z = trip.van.position.z;
    run(trip, 1, keys("throttle"));
    expect(trip.time).toBe(time);
    expect(trip.van.position.z).toBe(z);
  });

  it("фари перемикаються по колу", () => {
    const trip = driving();
    trip.action("lights");
    expect(trip.van.lights).toBe(2);
    trip.action("lights");
    expect(trip.van.lights).toBe(0);
    expect(trip.brief).toBe("Фари вимкнено");
  });

  it("евакуація коштує грошей і повертає бус на дорогу", () => {
    const trip = driving();
    trip.van.spawn({ x: 60, z: 0, yaw: 2 });
    trip.action("recover");
    expect(trip.state).toBe(TripState.RECOVER);
    expect(trip.costs).toBe(FINES.evacuation.amount);
    run(trip, TRIP.evacuationSeconds + 0.1);
    expect(trip.state).toBe(TripState.DRIVE);
  });

  it("на швидкості евакуацію не викликати", () => {
    const trip = driving();
    run(trip, 3, keys("throttle"));
    trip.action("recover");
    expect(trip.state).toBe(TripState.DRIVE);
    expect(trip.costs).toBe(0);
  });

  it("без пального рейс закінчується буксируванням", () => {
    const trip = driving();
    trip.van.fuel = 0;
    run(trip, 0.1);
    expect(trip.state).toBe(TripState.RESULT);
    expect(trip.result.success).toBe(false);
    expect(trip.result.title).toBe("Закінчилося пальне");
    expect(trip.fines).toContainEqual([
      FINES.towing.reason,
      FINES.towing.amount,
    ]);
  });
});

describe("КПП у рейсі", () => {
  it("повільний під'їзд зупиняє бус на огляд", () => {
    const trip = atCheckpoint();
    expect(trip.state).toBe(TripState.INSPECTION);
    expect(trip.van.speed).toBe(0);
  });

  it("на огляді працюють лише дії огляду", () => {
    const trip = atCheckpoint();
    trip.action("board");
    trip.action("map");
    expect(trip.state).toBe(TripState.INSPECTION);
  });

  it("легальний вантаж із документами — проїзд і мета змінюється на розвантаження", () => {
    const trip = atCheckpoint({ slots: [0, 1, -1, -1, -1, -1] });
    trip.action("papers");
    expect(trip.state).toBe(TripState.DRIVE);
    expect(trip.gate).toBe(Gate.CLEAR);
    expect(trip.goal).toBe(UNLOAD_POINT);
    expect(trip.costs).toBe(0);
    run(trip, 1);
    expect(trip.open).toBeGreaterThan(0.9);
  });

  it("прорив: штраф, розшук і погоня охорони", () => {
    const trip = atCheckpoint();
    trip.action("flee");
    expect(trip.gate).toBe(Gate.BROKEN);
    expect(trip.wanted).toBe(1);
    expect(trip.guard.mode).toBe(PatrolMode.PURSUIT);
    expect(trip.costs).toBe(FINES.barrier.amount);
    expect(trip.threat).toBe(trip.guard);
  });

  it("таран шлагбаума на швидкості теж рахується як прорив", () => {
    const trip = driving();
    trip.van.spawn({ x: CHECKPOINT[0], z: CHECKPOINT[1] + 30, yaw: 0 });
    for (let i = 0; i < 6 * 120 && trip.gate === Gate.CLOSED; i++) {
      trip.step(keys("throttle"));
    }
    expect(trip.gate).toBe(Gate.BROKEN);
    expect(trip.state).toBe(TripState.DRIVE);
  });

  it("зупинка в зеленому колі завершує рейс з оплатою мінус витрати", () => {
    const trip = driving();
    trip.charge(FINES.bribe);
    trip.van.spawn({ x: UNLOAD_POINT[0], z: UNLOAD_POINT[1] + 2, yaw: 0 });
    run(trip, 1.5);
    expect(trip.state).toBe(TripState.RESULT);
    expect(trip.result).toEqual({
      success: true,
      title: "Доставлено в обхід КПП",
      gross: trip.load.price,
      net: trip.load.price - FINES.bribe.amount,
    });
  });
});

describe("патруль", () => {
  it("помічає бус із фарами поруч і починає погоню", () => {
    const trip = driving();
    trip.van.spawn({ x: 57, z: -2, yaw: 2.5 });
    let noticed = false;
    for (let i = 0; i < 15 * 120 && !noticed; i++) {
      trip.step(keys());
      noticed = trip.patrol.mode === PatrolMode.PURSUIT;
    }
    expect(noticed).toBe(true);
    expect(trip.wanted).toBe(1);
    expect(trip.brief).toBe("Патруль помітив бус");
  });

  it("бус без світла й двигуна в кущах далеко від дороги майже невидимий", () => {
    const trip = driving();
    const { patrol, van } = trip;
    van.lights = 0;
    van.engine = false;
    van.spawn({ x: patrol.x + 25, z: patrol.z, yaw: 0 });
    const view = patrol.observe(van);
    expect(view.dark).toBe(true);
    van.lights = 2;
    van.engine = true;
    expect(patrol.observe(van).rate).toBeGreaterThan(view.rate);
  });
});
