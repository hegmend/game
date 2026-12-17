/*
 * «Золоті» сценарії: програють цілий шматок гри з фіксованими натисканнями
 * й порівнюють стан зі знімком (tests/__snapshots__). Знімок записано
 * на коді до рефакторингу, тож будь-яка випадкова зміна поведінки
 * (фізика, патруль, КПП, пішки, штрафи) зламає цей тест.
 */
import { describe, expect, it } from "vitest";
import { createTrip, keys, run, snapshot } from "./helpers.js";
import { CHECKPOINT, UNLOAD_POINT } from "../js/game/map.js";

/** Сіди, рівномірно розкидані по діапазону: перше випадкове число в кожного різне. */
const SPREAD_SEEDS = [2075, 2385, 114, 423, 733, 1043, 1352, 1662];

/** Програє сценарій [[секунди, клавіші | дія]] і знімає стан після кожного кроку. */
function play(trip, script) {
  const frames = [];
  for (const [what, arg] of script) {
    if (what === "act") trip.action(arg);
    else run(trip, what, keys(...(arg ?? [])));
    frames.push(snapshot(trip));
  }
  return frames;
}

describe("золоті сценарії", () => {
  it("траса: сісти, їхати, кермувати, гальмувати, вийти, пройтися", () => {
    const trip = createTrip({ depot: 0 });
    const frames = play(trip, [
      ["act", "board"],
      [4, ["throttle"]],
      [2, ["throttle", "left"]],
      [3, ["throttle"]],
      ["act", "lights"],
      ["act", "horn"],
      [2, ["throttle", "right", "low"]],
      [4, ["reverse"]],
      [1],
      ["act", "board"],
      [2, ["throttle"]],
      [1, ["right", "low"]],
      ["act", "lights"],
      ["act", "board"],
      [3, ["throttle"]],
      ["act", "ignition"],
      [2],
    ]);
    expect(frames).toMatchSnapshot();
  });

  it("ліс: багнюка на пониженій і перегрів", () => {
    const trip = createTrip({ depot: 1 });
    const frames = play(trip, [
      ["act", "board"],
      [6, ["throttle", "low"]],
      [3, ["throttle", "low", "left"]],
      [6, ["throttle"]],
      [2, ["hand"]],
    ]);
    expect(frames).toMatchSnapshot();
  });

  it("КПП: огляд і показ документів", () => {
    const trip = createTrip({ depot: 0, seed: 7 });
    trip.action("board");
    trip.van.spawn({ x: CHECKPOINT[0], z: CHECKPOINT[1] + 9, yaw: 0 });
    const frames = play(trip, [[0.5], ["act", "papers"], [3, ["throttle"]]]);
    expect(frames).toMatchSnapshot();
  });

  it("КПП: прорив, погоня охорони", () => {
    const trip = createTrip({ depot: 2, seed: 3 });
    trip.action("board");
    trip.van.spawn({ x: CHECKPOINT[0], z: CHECKPOINT[1] + 9, yaw: 0 });
    const frames = play(trip, [
      [0.5],
      ["act", "flee"],
      [4, ["throttle"]],
      [4, ["throttle", "left"]],
      [6],
    ]);
    expect(frames).toMatchSnapshot();
  });

  it("КПП: прихований вантаж і документи з різним сідом", () => {
    const results = [];
    for (const seed of SPREAD_SEEDS) {
      const trip = createTrip({ depot: 1, seed, declareIllegal: false });
      trip.action("board");
      trip.van.spawn({ x: CHECKPOINT[0], z: CHECKPOINT[1] + 9, yaw: 0 });
      run(trip, 0.5);
      trip.action("papers");
      results.push(snapshot(trip));
    }
    expect(results.map((s) => s.state)).toContain("result");
    expect(results.map((s) => s.state)).toContain("drive");
    expect(results).toMatchSnapshot();
  });

  it("патруль помічає бус і блокує його", () => {
    const trip = createTrip({ depot: 0 });
    trip.action("board");
    trip.van.spawn({ x: 57, z: -2, yaw: 2.5 });
    const frames = [];
    for (let i = 0; i < 30 && trip.state === "drive"; i++) {
      run(trip, 1);
      frames.push(snapshot(trip));
    }
    expect(frames.at(-1).result?.title).toBe("Патруль заблокував бус");
    expect(frames).toMatchSnapshot();
  });

  it("КПП: хабар із різним сідом", () => {
    const results = [];
    for (const seed of SPREAD_SEEDS) {
      const trip = createTrip({ depot: 2, seed });
      trip.action("board");
      trip.van.spawn({ x: CHECKPOINT[0], z: CHECKPOINT[1] + 9, yaw: 0 });
      run(trip, 0.5);
      trip.action("pay");
      results.push(snapshot(trip));
    }
    expect(results).toMatchSnapshot();
  });

  it("розвантаження й евакуація", () => {
    const trip = createTrip({ depot: 0 });
    trip.action("board");
    trip.van.spawn({ x: 60, z: 0, yaw: 2 });
    const frames = play(trip, [[2, ["throttle"]], ["act", "recover"], [5]]);
    trip.van.spawn({ x: UNLOAD_POINT[0], z: UNLOAD_POINT[1] + 2, yaw: 0 });
    frames.push(...play(trip, [[1.5]]));
    expect(frames).toMatchSnapshot();
  });
});
