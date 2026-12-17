/*
 * Спільні помічники для тестів: один рельєф на весь тестовий файл,
 * детермінований рейс і «програвач» сценаріїв натискання клавіш.
 */
import { Terrain } from "../js/game/terrain.js";
import { DEPOTS } from "../js/game/map.js";
import { Trip } from "../js/game/trip.js";
import { seededRandom } from "../js/game/utils.js";

let sharedTerrain = null;

/** Рельєф будується ~секунду, тому кешуємо його на весь процес. */
export function getTerrain() {
  if (!sharedTerrain) sharedTerrain = new Terrain();
  return sharedTerrain;
}

/** Новий рейс із детермінованим генератором випадковості. */
export function createTrip({
  depot = 0,
  slots,
  declareIllegal = true,
  seed = 42,
  driver = 0,
} = {}) {
  const base = DEPOTS[depot];
  return new Trip(
    getTerrain(),
    base,
    slots ?? base.load,
    declareIllegal,
    seededRandom(seed),
    driver,
  );
}

/** Набір затиснутих клавіш у форматі, який очікує trip.step(isDown). */
export function keys(...held) {
  const set = new Set(held);
  return (action) => set.has(action);
}

/** Крутить фіксований крок симуляції `seconds` секунд із затиснутими клавішами. */
export function run(trip, seconds, held = keys(), onStep) {
  const steps = Math.round(seconds * 120);
  for (let i = 0; i < steps; i++) {
    trip.step(held);
    onStep?.(trip, i);
  }
}

const r = (value) =>
  typeof value === "number" ? Number(value.toPrecision(10)) : value;

/** Компактний зріз стану рейсу для порівняння зі знімком. */
export function snapshot(trip) {
  const { van, patrol, guard, walk } = trip;
  return {
    state: trip.state,
    walking: trip.walking,
    gate: trip.gate,
    wanted: trip.wanted,
    costs: trip.costs,
    brief: trip.brief,
    van: {
      x: r(van.position.x),
      y: r(van.position.y),
      z: r(van.position.z),
      yaw: r(van.yaw),
      speed: r(van.speed),
      fuel: r(van.fuel),
      temp: r(van.temp),
      battery: r(van.battery),
      engine: van.engine,
      gear: van.gear,
      surface: van.surface,
      travel: r(van.travel),
    },
    patrol: {
      x: r(patrol.x),
      z: r(patrol.z),
      mode: patrol.mode,
      alert: r(patrol.alert),
    },
    guard: {
      x: r(guard.x),
      z: r(guard.z),
      mode: guard.mode,
      alert: r(guard.alert),
    },
    hero: { x: r(walk.hero.x), z: r(walk.hero.z), y: r(walk.hero.y) },
    result: trip.result ?? null,
  };
}
