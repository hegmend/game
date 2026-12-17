/*
 * Карта світу: бази (DEPOTS), ключові точки (розвилка, КПП, розвантаження), дороги,
 * калюжі з багнюкою та типи покриття (SURFACES) з їхнім зчепленням і опором кочення.
 */
import { clamp, smoothstep } from "./utils.js";

const DEPOTS = [
    {
      name: "Легальна база біля траси",
      short: "Траса",
      x: -22,
      z: 278,
      start: 0,
      rate: 1,
      risk: 0.12,
      desc: "Рівний асфальт. На трасі працює патруль.",
      load: [0, 1, 0, 1, -1, -1],
    },
    {
      name: "Закинутий склад у лісі",
      short: "Ліс",
      x: -145,
      z: 232,
      start: 1,
      rate: 1.38,
      risk: 0.26,
      desc: "Колія, вологий підйом та глина. Знадобиться понижена.",
      load: [1, 0, 2, 3, -1, -1],
    },
    {
      name: "Тіньова промзона",
      short: "Промзона",
      x: 136,
      z: 262,
      start: 2,
      rate: 1.65,
      risk: 0.52,
      desc: "Битий бетон і гравій. Підвищений ризик огляду.",
      load: [3, 4, 2, 0, 1, -1],
    },
  ],
  FORK_POINT = [0, 72],
  CHECKPOINT = [24, -236],
  UNLOAD_POINT = [24, -312],
  ROADS = [
    {
      id: "highway",
      name: "Траса",
      width: 5.3,
      points: [
        [-22, 299],
        [-22, 244],
        [-15, 212],
        [-2, 188],
        [3, 155],
        [0, 121],
        FORK_POINT,
        [8, 47],
        [34, 19],
        [57, -2],
        [71, -24],
        [74, -56],
        [67, -81],
        [47, -110],
        [29, -133],
        [21, -166],
        [24, -196],
        CHECKPOINT,
        [24, -264],
        UNLOAD_POINT,
        [24, -328],
      ],
    },
    {
      id: "forest",
      name: "Лісовий виїзд",
      width: 3.85,
      points: [
        [-145, 249],
        [-145, 205],
        [-140, 186],
        [-117, 163],
        [-92, 157],
        [-68, 139],
        [-60, 115],
        [-43, 98],
        [-18, 90],
        FORK_POINT,
      ],
    },
    {
      id: "industrial",
      name: "Промисловий виїзд",
      width: 4.25,
      points: [
        [136, 279],
        [136, 229],
        [128, 209],
        [109, 186],
        [83, 177],
        [65, 159],
        [56, 136],
        [31, 120],
        [0, 121],
      ],
    },
    {
      id: "bypass",
      name: "Об’їзна",
      width: 3.85,
      points: [
        FORK_POINT,
        [-18, 52],
        [-44, 39],
        [-78, 32],
        [-101, 11],
        [-113, -16],
        [-111, -43],
        [-97, -71],
        [-110, -100],
        [-139, -122],
        [-155, -151],
        [-154, -176],
        [-143, -198],
        [-116, -218],
        [-98, -247],
        [-72, -269],
        [-40, -276],
        [-12, -296],
        UNLOAD_POINT,
      ],
    },
  ],
  WORLD_GRID = { x: 350, z: 350, step: 1.25 },
  MUD_PATCHES = [
    [-142, 193, 5.3, 7],
    [-99, 159, 10, 4.4],
    [-61, 119, 4.3, 6.7],
    [-90, 21, 8, 6],
    [-110, -38, 5, 9],
    [-122, -109, 7, 6],
    [-154, -169, 5.6, 9],
    [-96, -249, 6, 6],
    [-44, -276, 8, 5],
    [48, -230, 15, 26],
    [-7, -239, 19, 28],
    [104, 185, 6, 4],
  ],
  ROAD_EDGES = [];

for (const road of ROADS) {
  ((road.length = 0), (road.edges = []));
  for (let i = 1; i < road.points.length; i++) {
    const [x0, z0] = road.points[i - 1],
      [x1, z1] = road.points[i],
      dx = x1 - x0,
      dz = z1 - z0,
      len = Math.hypot(dx, dz);
    let edge = {
      x: x0,
      z: z0,
      dx: dx,
      dz: dz,
      len: len,
      inv: 1 / (len * len),
      start: road.length,
      route: road,
    };
    (ROAD_EDGES.push(edge), road.edges.push(edge), (road.length += len));
  }
}

function pointOnRoad(road, distance) {
  let edge =
      road.edges.find(
        (candidate) => candidate.start + candidate.len >= distance,
      ) || road.edges.at(-1),
    k = clamp((distance - edge.start) / edge.len, 0, 1);
  return {
    x: edge.x + edge.dx * k,
    z: edge.z + edge.dz * k,
    yaw: Math.atan2(-edge.dx, -edge.dz),
  };
}

function nearestRoadPoint(x, z, road) {
  let bestDistSq = 1 / 0,
    bestEdge,
    bestK;
  for (const edge of road ? road.edges : ROAD_EDGES) {
    const dx = x - edge.x,
      dz = z - edge.z,
      k = clamp((dx * edge.dx + dz * edge.dz) * edge.inv, 0, 1),
      distSq = (dx - k * edge.dx) ** 2 + (dz - k * edge.dz) ** 2;
    distSq < bestDistSq &&
      ((bestDistSq = distSq), (bestEdge = edge), (bestK = k));
  }
  const best = bestEdge;
  return {
    d: Math.sqrt(bestDistSq),
    x: best.x + bestK * best.dx,
    z: best.z + bestK * best.dz,
    s: best.start + bestK * best.len,
    yaw: Math.atan2(-best.dx, -best.dz),
    id: best.route.id,
    width: best.route.width,
  };
}

function mudAmount(x, z) {
  let amount = 0;
  for (const [cx, cz, rx, rz] of MUD_PATCHES)
    Math.abs(x - cx) > rx * 1.4 ||
      Math.abs(z - cz) > rz * 1.4 ||
      (amount = Math.max(
        amount,
        1 - smoothstep(0.42, 1.58, ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2),
      ));
  return amount;
}

function depotAt(x, z) {
  for (const depot of DEPOTS)
    if (Math.abs(x - depot.x) < 17 && Math.abs(z - depot.z) < 15) return depot;
  return null;
}

function surfaceAt(x, z, road = nearestRoadPoint(x, z), mud = mudAmount(x, z)) {
  if (mud > 0.32) return "mud";
  const depot = depotAt(x, z);
  return depot
    ? ["asphalt", "gravel", "concrete"][depot.start]
    : Math.abs(x - 24) < 14 && Math.abs(z + 312) < 12
      ? "concrete"
      : road.d < road.width
        ? road.id === "highway"
          ? "asphalt"
          : "gravel"
        : road.d < road.width + 1.5
          ? "shoulder"
          : "grass";
}

const SURFACES = {
  asphalt: { name: "Асфальт", grip: 1.04, roll: 0.016, color: 4343901 },
  concrete: { name: "Бетон", grip: 0.84, roll: 0.026, color: 7567237 },
  gravel: { name: "Гравій", grip: 0.67, roll: 0.048, color: 10058857 },
  shoulder: { name: "Узбіччя", grip: 0.52, roll: 0.062, color: 8418409 },
  grass: { name: "Трава", grip: 0.51, roll: 0.085, color: 3692114 },
  mud: { name: "Багнюка", grip: 0.32, roll: 0.148, color: 4995389 },
};

export {
  CHECKPOINT,
  DEPOTS,
  FORK_POINT,
  MUD_PATCHES,
  mudAmount,
  nearestRoadPoint,
  pointOnRoad,
  ROADS,
  surfaceAt,
  SURFACES,
  UNLOAD_POINT,
  WORLD_GRID,
};
