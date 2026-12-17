/*
 * Патрульна машина й охорона КПП: патрулювання дороги, помічання бусa, переслідування.
 *
 * Режими (PatrolMode):
 *   patrol  — їздить трасою туди-сюди, поступово «помічає» бус (alert 0…1);
 *   pursuit — женеться за бусом; якщо довго його не бачить, повертається;
 *   return  — їде назад на маршрут (патруль) або на пост (охорона КПП);
 *   standby — охорона стоїть на посту біля КПП, доки бус не прорве шлагбаум.
 */
import { Body, Box, Vec3 } from "cannon-es";
import { clamp } from "./utils.js";
import { CHECKPOINT, nearestRoadPoint, pointOnRoad, ROADS } from "./map.js";
import { PATROL } from "./config.js";

const { cos, sin, hypot, abs, atan2 } = Math;

export const PatrolMode = Object.freeze({
  PATROL: "patrol",
  PURSUIT: "pursuit",
  RETURN: "return",
  STANDBY: "standby",
});

/** Пост охорони біля КПП. */
const GUARD_POST = { x: CHECKPOINT[0] + 7.7, z: CHECKPOINT[1] + 23, yaw: 0.38 };

/** Найкоротша різниця кутів у межах (-π, π]. */
const angleDelta = (to, from) => atan2(sin(to - from), cos(to - from));

class PatrolCar {
  constructor(terrain, world, isGuard = false) {
    this.terrain = terrain;
    this.road = ROADS[0];
    this.roadPos = nearestRoadPoint(66, -14, this.road).s;
    this.direction = -1;
    /** Межі маршруту патруля вздовж траси. */
    this.start = nearestRoadPoint(-11, 206, this.road).s;
    this.end = nearestRoadPoint(24, -194, this.road).s;
    this.mode = PatrolMode.PATROL;
    /** Наскільки патруль упевнений, що помітив бус, 0…1. */
    this.alert = 0;
    /** Скільки секунд бус поза увагою під час погоні. */
    this.lost = 0;
    /** Лічильник блокування буса; на TRIP.interceptLimit рейс зірвано. */
    this.intercept = 0;
    this.sees = false;
    const start = pointOnRoad(this.road, this.roadPos);
    this.x = start.x;
    this.z = start.z;
    this.yaw = start.yaw + Math.PI;
    this.body = new Body({
      type: Body.KINEMATIC,
      mass: 0,
      shape: new Box(new Vec3(0.98, 0.63, 2.14)),
    });
    this.guard = isGuard;
    if (isGuard) {
      this.x = GUARD_POST.x;
      this.z = GUARD_POST.z;
      this.yaw = GUARD_POST.yaw;
      this.mode = PatrolMode.STANDBY;
    }
    world.addBody(this.body);
    this.sync();
  }

  /** Перенести фізичне тіло туди, де зараз машина. */
  sync() {
    this.y = this.terrain.height(this.x, this.z);
    this.body.position.set(this.x, this.y + 0.8, this.z);
    this.body.quaternion.setFromAxisAngle(new Vec3(0, 1, 0), this.yaw);
    this.body.aabbNeedsUpdate = true;
  }

  /**
   * Що патруль бачить і чує: відстань, чи бус у полі зору, в укритті, без світла,
   * і швидкість, з якою росте тривога (rate).
   */
  observe(van) {
    const dx = van.position.x - this.x;
    const dz = van.position.z - this.z;
    const dist = hypot(dx, dz);
    const facing =
      (-dx * sin(this.yaw) - dz * cos(this.yaw)) / Math.max(0.1, dist);
    const inCover = this.terrain.cover(van.position.x, van.position.z);
    const offRoad =
      nearestRoadPoint(van.position.x, van.position.z, this.road).d > 6;
    const inCone = facing > cos(0.51);
    const dark = !van.beam && !van.engine && van.speed < 1.3;
    const baseRange =
      (inCone ? 32 : 8) +
      (van.beam === 2 ? 58 : van.beam === 1 ? 36 : 0) +
      (van.engine ? 9 : 0);
    const range =
      dark && (inCover || offRoad)
        ? 4.1
        : baseRange * (inCover ? 0.53 : 1) * (offRoad ? 0.82 : 1);
    const hearRange = van.engine ? 13 + van.speed * 0.28 : 2.8;
    const visible =
      dist < range &&
      !this.terrain.obscured(this.x, this.z, van.position.x, van.position.z);
    const rate =
      (visible
        ? (0.066 +
            0.2 * van.beam +
            (van.engine ? 0.095 : 0) +
            (inCone ? 0.115 : 0)) *
          (1 - (0.47 * dist) / range)
        : 0) + (dist < hearRange ? 0.114 : 0);
    return {
      dist,
      rate,
      cover: inCover,
      offRoad,
      cone: inCone,
      visible,
      dark,
      along: facing * dist,
      heard: dist < hearRange,
    };
  }

  pursue() {
    this.alert = 1;
    this.mode = PatrolMode.PURSUIT;
    this.lost = 0;
    this.track = null;
  }

  release() {
    this.mode = PatrolMode.RETURN;
    this.alert = 0;
    this.intercept = 0;
    this.lost = 0;
  }

  step(van, dt) {
    if (this.mode === PatrolMode.STANDBY) return;
    const view = this.observe(van);
    this.view = view;
    this.sees = view.visible;
    this.alert = clamp(this.alert + dt * (view.rate || -0.14), 0, 1);
    if (this.mode === PatrolMode.PATROL && this.alert >= 1) this.pursue();

    if (this.mode === PatrolMode.PATROL || this.isOvertaken(van, view)) {
      this.followRoad(dt);
    } else if (this.chase(van, view, dt)) {
      return;
    }
    this.sync();
  }

  /** Бус обігнав патруль і їде в той самий бік: простіше їхати дорогою далі. */
  isOvertaken(van, view) {
    return (
      this.mode === PatrolMode.PURSUIT &&
      !this.guard &&
      view.along > -4 &&
      van.speed > 4 &&
      van.body.velocity.x * sin(this.yaw) +
        van.body.velocity.z * cos(this.yaw) >
        3
    );
  }

  /** Рух трасою туди-сюди між start і end. */
  followRoad(dt) {
    this.roadPos += this.direction * PATROL.speed * dt;
    if (this.roadPos < this.start || this.roadPos > this.end) {
      this.direction *= -1;
      this.roadPos = clamp(this.roadPos, this.start, this.end);
    }
    const here = pointOnRoad(this.road, this.roadPos);
    const ahead = pointOnRoad(this.road, this.roadPos + this.direction * 4);
    const targetYaw = atan2(here.x - ahead.x, here.z - ahead.z);
    this.yaw += clamp(angleDelta(targetYaw, this.yaw), -2.9 * dt, 2.9 * dt);
    this.x = here.x + cos(this.yaw) * 2.25;
    this.z = here.z - sin(this.yaw) * 2.25;
  }

  /**
   * Погоня за бусом або повернення на маршрут / пост.
   * Повертає true, якщо охорона щойно стала на пост (тоді sync уже зроблено).
   */
  chase(van, view, dt) {
    const dist = view.dist;
    if (view.visible || view.heard || !this.track) {
      // Ціль трохи попереду буса, з урахуванням його швидкості.
      this.track = {
        x: van.position.x + van.body.velocity.x * 0.42,
        z: van.position.z + van.body.velocity.z * 0.42,
      };
    }
    let { x: tx, z: tz } = this.track;
    if (this.mode === PatrolMode.RETURN) {
      if (this.guard) {
        tx = GUARD_POST.x;
        tz = GUARD_POST.z;
        if (hypot(tx - this.x, tz - this.z) < 1.6) {
          this.mode = PatrolMode.STANDBY;
          this.yaw = GUARD_POST.yaw;
          this.sync();
          return true;
        }
      } else {
        const nearest = nearestRoadPoint(this.x, this.z, this.road);
        this.roadPos = clamp(nearest.s, this.start, this.end);
        const point = pointOnRoad(this.road, this.roadPos);
        tx = point.x;
        tz = point.z;
        if (hypot(tx - this.x, tz - this.z) < 3) {
          this.mode = PatrolMode.PATROL;
          this.alert = 0;
        }
      }
    }
    [tx, tz] = this.routeThroughCheckpoint(tx, tz);

    const dx = tx - this.x;
    const dz = tz - this.z;
    const heading = this.avoidTrees(atan2(-dx, -dz));
    const turn = angleDelta(heading, this.yaw);
    this.yaw += clamp(turn, -dt * 2.25, dt * 2.25);
    const speed =
      clamp(this.terrain.ground(this.x, this.z).grip * 18, 4, 17) *
      (abs(turn) > 1.2 ? 0.16 : 1);
    const nextX = this.x - sin(this.yaw) * speed * dt;
    const nextZ = this.z - cos(this.yaw) * speed * dt;
    const shouldMove =
      this.mode === PatrolMode.RETURN || (dist > 6.1 && hypot(dx, dz) > 1.5);
    if (shouldMove && !this.hitsBuilding(nextX, nextZ)) {
      this.x = nextX;
      this.z = nextZ;
    }
    if (this.mode === PatrolMode.PURSUIT) this.updatePursuit(van, view, dt);
    return false;
  }

  /** Якщо ціль по інший бік КПП, їхати через сам проїзд, а не крізь паркан. */
  routeThroughCheckpoint(tx, tz) {
    if (
      (tz - CHECKPOINT[1]) * (this.z - CHECKPOINT[1]) < 0 &&
      abs(this.x - CHECKPOINT[0]) < 23 &&
      abs(this.z - CHECKPOINT[1]) < 32
    ) {
      const side = Math.sign(this.z - CHECKPOINT[1]);
      const gapX = CHECKPOINT[0];
      return [gapX, CHECKPOINT[1] + side * (abs(this.x - gapX) > 3.3 ? 6 : -5)];
    }
    return [tx, tz];
  }

  /** Якщо за 4 м попереду дерево — звернути від нього. */
  avoidTrees(heading) {
    const probeX = this.x - 4 * sin(heading);
    const probeZ = this.z - 4 * cos(heading);
    for (const tree of this.terrain.trees) {
      if (abs(tree.x - probeX) > 2.4) continue;
      if (hypot(tree.x - probeX, tree.z - probeZ) > 2.4) continue;
      const treeOnLeft =
        (tree.x - this.x) * cos(heading) - (tree.z - this.z) * sin(heading) > 0;
      return heading + (treeOnLeft ? 1 : -1) * 0.89;
    }
    return heading;
  }

  hitsBuilding(x, z) {
    return this.terrain.blocks.some(
      (block) =>
        abs(x - block.x) < block.w / 2 + 0.83 &&
        abs(z - block.z) < block.l / 2 + 0.83,
    );
  }

  /** Лічильники перехоплення й «втрати» буса під час погоні. */
  updatePursuit(van, view, dt) {
    const { intercept } = PATROL;
    const dist = view.dist;
    const blocking =
      dist < intercept.distance &&
      van.speed < intercept.vanSpeed &&
      (view.visible || view.heard);
    this.intercept = clamp(
      this.intercept + (blocking ? dt : -dt * intercept.decay),
      0,
      intercept.max,
    );
    this.lost =
      (!view.visible && !view.heard) || dist > PATROL.loseDistance
        ? this.lost + dt
        : 0;
    if (this.lost > PATROL.loseAfter) this.release();
  }
}

export { PatrolCar };
