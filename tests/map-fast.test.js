/*
 * Пришвидшені пошуки на карті (відсікання відрізків доріг, межі калюж)
 * мають давати точно той самий результат, що й простий перебір.
 */
import { describe, expect, it } from "vitest";
import {
  MUD_PATCHES,
  mudAmount,
  nearestRoadPoint,
  ROADS,
  WORLD_GRID,
} from "../js/game/map.js";
import { clamp, seededRandom, smoothstep } from "../js/game/utils.js";

/** Еталон: перебір усіх відрізків, як було до оптимізації. */
function nearestRoadPointSlow(x, z, road) {
  let bestDistSq = Infinity;
  let bestEdge;
  let bestK;
  for (const edge of road ? road.edges : ROADS.flatMap((r) => r.edges)) {
    const dx = x - edge.x;
    const dz = z - edge.z;
    const k = clamp((dx * edge.dx + dz * edge.dz) * edge.inv, 0, 1);
    const distSq = (dx - k * edge.dx) ** 2 + (dz - k * edge.dz) ** 2;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestEdge = edge;
      bestK = k;
    }
  }
  return {
    d: Math.sqrt(bestDistSq),
    x: bestEdge.x + bestK * bestEdge.dx,
    z: bestEdge.z + bestK * bestEdge.dz,
    s: bestEdge.start + bestK * bestEdge.len,
    yaw: Math.atan2(-bestEdge.dx, -bestEdge.dz),
    id: bestEdge.route.id,
    width: bestEdge.route.width,
  };
}

function mudAmountSlow(x, z) {
  let amount = 0;
  for (const [cx, cz, rx, rz] of MUD_PATCHES) {
    if (Math.abs(x - cx) > rx * 1.4 || Math.abs(z - cz) > rz * 1.4) continue;
    amount = Math.max(
      amount,
      1 - smoothstep(0.42, 1.58, ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2),
    );
  }
  return amount;
}

describe("швидкі пошуки на карті збігаються з перебором", () => {
  it("nearestRoadPoint: випадкові точки, усі дороги й кожна окремо", () => {
    const random = seededRandom(99);
    for (let i = 0; i < 200000; i++) {
      const x = (random() * 2 - 1) * 400;
      const z = (random() * 2 - 1) * 400;
      const road = i % 3 ? undefined : ROADS[i % ROADS.length];
      const fast = nearestRoadPoint(x, z, road);
      const slow = nearestRoadPointSlow(x, z, road);
      if (fast.d !== slow.d || fast.s !== slow.s || fast.id !== slow.id) {
        expect(fast).toEqual(slow);
      }
    }
  });

  it("nearestRoadPoint і mudAmount на всій сітці рельєфу", () => {
    const { x: hx, z: hz, step } = WORLD_GRID;
    let mismatches = 0;
    for (let x = -hx; x <= hx; x += step) {
      for (let z = hz; z >= -hz; z -= step) {
        const fast = nearestRoadPoint(x, z);
        const slow = nearestRoadPointSlow(x, z);
        if (fast.d !== slow.d || fast.s !== slow.s || fast.x !== slow.x) {
          mismatches++;
        }
        if (mudAmount(x, z) !== mudAmountSlow(x, z)) mismatches++;
      }
    }
    expect(mismatches).toBe(0);
  });
});

describe("укриття в кущах", () => {
  it("terrain.cover збігається з перебором усіх кущів", async () => {
    const { getTerrain } = await import("./helpers.js");
    const terrain = getTerrain();
    const coverSlow = (x, z) =>
      terrain.bushes.some(
        (bush) =>
          Math.abs(x - bush.x) < bush.size &&
          Math.hypot(x - bush.x, z - bush.z) < bush.size + 1,
      );
    const random = seededRandom(5);
    let covered = 0;
    for (let i = 0; i < 100000; i++) {
      // половина точок — біля кущів, щоб перевірити саме межу укриття
      const bush = terrain.bushes[i % terrain.bushes.length];
      const x =
        i % 2 ? (random() * 2 - 1) * 350 : bush.x + (random() * 2 - 1) * 4;
      const z =
        i % 2 ? (random() * 2 - 1) * 350 : bush.z + (random() * 2 - 1) * 4;
      const slow = coverSlow(x, z);
      expect(terrain.cover(x, z)).toBe(slow);
      if (slow) covered++;
    }
    expect(covered).toBeGreaterThan(1000);
  });
});
