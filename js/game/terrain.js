/*
 * Рельєф: функція висоти пагорбів, сітка висот, розставлення дерев і будівель,
 * а також фізичний світ cannon-es із землею-heightfield (Terrain.physics()).
 */
import { Body, Box, Heightfield, SAPBroadphase, Vec3, World } from "cannon-es";
import { clamp, seededRandom, smoothstep } from "./utils.js";
import {
  DEPOTS,
  mudAmount,
  nearestRoadPoint,
  surfaceAt,
  SURFACES,
  WORLD_GRID,
} from "./map.js";

const { sin, cos, exp, abs, max, hypot } = Math;
const { x: WORLD_HALF_X, z: WORLD_HALF_Z, step: GRID_STEP } = WORLD_GRID;

const gaussianBump = (x, z, cx, cz, rx, rz) =>
  exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));

function hillHeight(x, z) {
  return (
    5.3 * sin(z * 0.024) +
    3.4 * cos(x * 0.033 + z * 0.011) +
    1.9 * sin(x * 0.057 - z * 0.018) +
    15 * gaussianBump(x, z, -105, -29, 61, 50) +
    14 * gaussianBump(x, z, -149, -155, 44, 57) +
    10 * gaussianBump(x, z, -109, 155, 60, 38) -
    6 * gaussianBump(x, z, -145, 211, 45, 36)
  );
}

function groundHeight(x, z, road, mud) {
  const roadsideDist = road.d - road.width;
  const offRoad = smoothstep(1, 16, roadsideDist);
  let h = hillHeight(x, z);
  if (road.id === "highway") {
    h +=
      0.48 *
      (hillHeight(road.x, road.z) - h) *
      (1 - smoothstep(4.4, 10, road.d));
  }
  h +=
    offRoad *
    (1.8 * sin(x * 0.183 + z * 0.084) + 1.1 * cos(z * 0.237 - x * 0.079));
  h -= 0.56 * exp(-(((roadsideDist - 2.36) / 1.22) ** 2));
  const noise =
    sin(x * 2.11 + z * 1.65) * cos(z * 1.83) + 0.8 * sin(z * 2.4 + x);
  h += (road.id === "highway" ? 0.004 : 0.039) * noise;
  if (road.id !== "highway") {
    h -= 0.067 * exp(-(((road.d - 0.84) / 0.44) ** 2));
  }
  for (const [bumpX, bumpZ] of [
    [-18, 224],
    [3, 162],
    [53, 1],
    [71, -42],
    [36, -125],
    [131, 213],
    [59, 146],
  ]) {
    h -= 0.173 * gaussianBump(x, z, bumpX, bumpZ, 1.17, 1.35);
  }
  h -= mud * (0.26 + 0.064 * noise);
  for (const depot of DEPOTS) {
    if (abs(x - depot.x) > 29 || abs(z - depot.z) > 29) {
      continue;
    }
    let blend = 1 - smoothstep(13, 28, max(abs(x - depot.x), abs(z - depot.z)));
    h +=
      blend *
      (hillHeight(depot.x, depot.z) -
        h +
        (depot.start === 2 ? 0.032 * noise : 0));
  }
  const checkpointBlend =
    (1 - smoothstep(20, 68, abs(x - 24))) * smoothstep(174, 211, -z);
  h += checkpointBlend * (-1.3 - h - mud * 0.23);
  h +=
    smoothstep(-21, -2, max(abs(x) - WORLD_HALF_X, abs(z) - WORLD_HALF_Z)) * 11;
  return Math.fround(h);
}

/** Розмір клітинки сітки кущів, м. */
const BUSH_CELL = 8;

/** Сітка кущів для швидкого пошуку: ключ «cx,cz» → кущі в цій клітинці. */
function buildBushGrid(bushes) {
  const cells = new Map();
  let reach = 0;
  for (const bush of bushes) {
    const key =
      Math.floor(bush.x / BUSH_CELL) + "," + Math.floor(bush.z / BUSH_CELL);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(bush);
    reach = Math.max(reach, bush.size + 1);
  }
  // невеликий запас на округлення
  return { cells, reach: reach + 1e-6 };
}

class Terrain {
  constructor() {
    this.nx = (WORLD_HALF_X * 2) / GRID_STEP + 1;
    this.nz = (WORLD_HALF_Z * 2) / GRID_STEP + 1;
    const count = this.nx * this.nz;
    this.xyz = new Float32Array(count * 3);
    this.meta = new Float32Array(count * 4);
    this.indices = new Uint32Array((this.nx - 1) * (this.nz - 1) * 6);
    this.kinds = [];
    this.data = [];
    let idx = 0;
    for (let ix = 0; ix < this.nx; ix++) {
      const column = [];
      this.data.push(column);
      for (let iz = 0; iz < this.nz; iz++) {
        const x = -WORLD_HALF_X + ix * GRID_STEP;
        const z = WORLD_HALF_Z - iz * GRID_STEP;
        const road = nearestRoadPoint(x, z);
        const mud = mudAmount(x, z);
        const height = groundHeight(x, z, road, mud);
        const vertex = ix * this.nz + iz;
        column.push(height);
        // Пишемо прямо в типізовані масиви (без тимчасових масивів на кожну з 314 тис. точок).
        this.xyz[vertex * 3] = x;
        this.xyz[vertex * 3 + 1] = height;
        this.xyz[vertex * 3 + 2] = z;
        this.kinds.push(surfaceAt(x, z, road, mud));
        this.meta[vertex * 4] =
          road.id === "highway"
            ? (x - road.x) * cos(road.yaw) - (z - road.z) * sin(road.yaw)
            : 40;
        this.meta[vertex * 4 + 1] = road.s;
        this.meta[vertex * 4 + 2] = mud;
        this.meta[vertex * 4 + 3] = road.d;
        if (ix && iz) {
          const diag = vertex - this.nz - 1;
          const up = vertex - 1;
          const left = vertex - this.nz;
          this.indices.set([diag, up, left, vertex, left, up], idx);
          idx += 6;
        }
      }
    }
    this.shape = new Heightfield(this.data, { elementSize: GRID_STEP });
    this.body = new Body({
      mass: 0,
      shape: this.shape,
      position: new Vec3(-WORLD_HALF_X, 0, WORLD_HALF_Z),
    });
    this.body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.buildObjects();
  }

  height(x, z) {
    const gx = clamp((WORLD_HALF_X + x) / GRID_STEP, 0, this.nx - 1.000001);
    const gz = clamp((WORLD_HALF_Z - z) / GRID_STEP, 0, this.nz - 1.000001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const data = this.data;
    return fx + fz <= 1
      ? data[ix][iz] * (1 - fx - fz) +
          data[ix + 1][iz] * fx +
          data[ix][iz + 1] * fz
      : data[ix + 1][iz + 1] * (fx + fz - 1) +
          data[ix][iz + 1] * (1 - fx) +
          data[ix + 1][iz] * (1 - fz);
  }

  ground(x, z) {
    return SURFACES[surfaceAt(x, z)];
  }

  buildObjects() {
    const rand = seededRandom(17483);
    this.trees = [];
    this.bushes = [];
    this.blocks = [];
    for (let i = 0; i < 7450; i++) {
      const x = (rand() * 2 - 1) * (WORLD_HALF_X - 4);
      const z = (rand() * 2 - 1) * (WORLD_HALF_Z - 4);
      const road = nearestRoadPoint(x, z);
      const roadsideDist = road.d - road.width;
      if (
        roadsideDist < 1.4 ||
        DEPOTS.some(
          (depot) => abs(depot.x - x) < 21 && abs(depot.z - z) < 22,
        ) ||
        (z < -201 && abs(x - 24) < 57) ||
        hypot(x, z - 72) < 17
      ) {
        continue;
      }
      if (roadsideDist < 4.4 || rand() < 0.25) {
        this.bushes.push({
          x: x,
          z: z,
          y: this.height(x, z),
          size: 1 + rand() * 1.35,
        });
        continue;
      }
      if (x > 0 && rand() > 0.63) {
        continue;
      }
      const treeHeight = 4.7 + rand() * 9;
      this.trees.push({
        x: x,
        z: z,
        y: this.height(x, z),
        h: treeHeight,
        r: 0.135 + treeHeight * 0.016,
      });
    }
    for (const depot of DEPOTS) {
      this.blocks.push({
        x: depot.x - 11,
        z: depot.z + 2,
        w: 10,
        h: 6.3,
        l: 19,
        type: "depot",
        d: depot,
      });
      this.blocks.push({
        x: depot.x + 9,
        z: depot.z + 7,
        w: 7,
        h: 3.6,
        l: 7,
        type: "office",
        d: depot,
      });
    }
    this.blocks.push(
      { x: 33, z: -238, w: 5, h: 3.6, l: 7, type: "office" },
      { x: 8, z: -325, w: 10, h: 6.3, l: 18, type: "depot" },
    );
    for (const side of [-1, 1]) {
      this.blocks.push({
        x: 24 + side * 14.5,
        z: -236,
        w: 18,
        h: 2.6,
        l: 0.44,
        type: "fence",
      });
    }
    for (const side of [-1, 1]) {
      this.blocks.push({
        x: 24 + side * 5.28,
        z: -236,
        w: 0.54,
        h: 5.1,
        l: 0.57,
        type: "post",
      });
    }
    for (const block of this.blocks) {
      block.y = this.height(block.x, block.z);
    }
    this.bushGrid = buildBushGrid(this.bushes);
  }

  /** Чи стоїть точка в кущах (укриття від патруля). */
  cover(x, z) {
    // Перевіряємо лише кущі з сусідніх клітинок сітки — результат той самий,
    // що й перебір усіх кущів, бо далі за reach жоден кущ точку не вкриває.
    const { cells, reach } = this.bushGrid;
    const cx0 = Math.floor((x - reach) / BUSH_CELL);
    const cx1 = Math.floor((x + reach) / BUSH_CELL);
    const cz0 = Math.floor((z - reach) / BUSH_CELL);
    const cz1 = Math.floor((z + reach) / BUSH_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const bushes = cells.get(cx + "," + cz);
        if (!bushes) continue;
        for (const bush of bushes) {
          if (
            Math.abs(x - bush.x) < bush.size &&
            hypot(x - bush.x, z - bush.z) < bush.size + 1
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  obscured(x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1) {
      return false;
    }
    for (const obj of [...this.trees, ...this.blocks]) {
      const proj = ((obj.x - x1) * dx + (obj.z - z1) * dz) / lenSq;
      if (
        !(proj < 0.02 || proj > 0.98) &&
        (obj.x - x1 - proj * dx) ** 2 + (obj.z - z1 - proj * dz) ** 2 <
          (obj.r || Math.min(obj.w, obj.l) * 0.52) ** 2
      ) {
        return true;
      }
    }
    let eye1 = this.height(x1, z1) + 1.55;
    let eye2 = this.height(x2, z2) + 1.3;
    for (let step = 0.08; step < 1; step += 0.08) {
      if (
        this.height(x1 + step * dx, z1 + step * dz) >
        eye1 + (eye2 - eye1) * step
      ) {
        return true;
      }
    }
    return false;
  }

  physics() {
    const world = new World({
      gravity: new Vec3(0, -9.81, 0),
    });
    world.broadphase = new SAPBroadphase(world);
    world.broadphase.axisIndex = 2;
    world.defaultContactMaterial.friction = 0.49;
    world.solver.iterations = 10;
    world.addBody(this.body);
    const addStaticBox = (x, y, z, sx, sy, sz) =>
      world.addBody(
        new Body({
          mass: 0,
          shape: new Box(new Vec3(sx / 2, sy / 2, sz / 2)),
          position: new Vec3(x, y + sy / 2, z),
        }),
      );
    for (const block of this.blocks) {
      addStaticBox(
        block.x,
        block.y - 0.34,
        block.z,
        block.w,
        block.h + 0.34,
        block.l,
      );
    }
    for (const [x, z, sx, sz] of [
      [-WORLD_HALF_X, 0, 2, WORLD_HALF_Z * 2],
      [WORLD_HALF_X, 0, 2, WORLD_HALF_Z * 2],
      [0, -WORLD_HALF_Z, WORLD_HALF_X * 2, 2],
      [0, WORLD_HALF_Z, WORLD_HALF_X * 2, 2],
    ]) {
      addStaticBox(x, -30, z, sx, 90, sz);
    }
    let lastX = Infinity;
    let lastZ = Infinity;
    let treeBodies = [];
    function updateTrees(x, z, trees) {
      if (!(hypot(x - lastX, z - lastZ) < 12)) {
        for (const body of treeBodies) {
          world.removeBody(body);
        }
        treeBodies = [];
        lastX = x;
        lastZ = z;
        for (const tree of trees) {
          if (abs(x - tree.x) < 38 && abs(z - tree.z) < 38) {
            const body = new Body({
              mass: 0,
              shape: new Box(new Vec3(tree.r, 2.65, tree.r)),
              position: new Vec3(tree.x, tree.y + 2.26, tree.z),
            });
            treeBodies.push(body);
            world.addBody(body);
          }
        }
      }
    }
    return {
      world: world,
      update: (x, z) => updateTrees(x, z, this.trees),
    };
  }
}

export { Terrain };
