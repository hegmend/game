/*
 * Патрульна машина й охорона КПП: патрулювання дороги, помічання, переслідування.
 */
import { Body, Box, Vec3 } from "cannon-es";
import { clamp } from "./utils.js";
import { CHECKPOINT, nearestRoadPoint, pointOnRoad, ROADS } from "./map.js";

const { cos, sin, hypot, abs, atan2 } = Math;

class PatrolCar {
  constructor(terrain, world, isGuard = false) {
    ((this.terrain = terrain),
      (this.road = ROADS[0]),
      (this.roadPos = nearestRoadPoint(66, -14, this.road).s),
      (this.direction = -1),
      (this.start = nearestRoadPoint(-11, 206, this.road).s),
      (this.end = nearestRoadPoint(24, -194, this.road).s),
      (this.mode = "patrol"),
      (this.alert = 0),
      (this.lost = 0),
      (this.intercept = 0),
      (this.sees = false));
    const start = pointOnRoad(this.road, this.roadPos);
    ((this.x = start.x),
      (this.z = start.z),
      (this.yaw = start.yaw + Math.PI),
      (this.body = new Body({
        type: Body.KINEMATIC,
        mass: 0,
        shape: new Box(new Vec3(0.98, 0.63, 2.14)),
      })),
      (this.guard = isGuard),
      isGuard &&
        ((this.x = CHECKPOINT[0] + 7.7),
        (this.z = CHECKPOINT[1] + 23),
        (this.yaw = 0.38),
        (this.mode = "standby")),
      world.addBody(this.body),
      this.sync());
  }
  sync() {
    ((this.y = this.terrain.height(this.x, this.z)),
      this.body.position.set(this.x, this.y + 0.8, this.z),
      this.body.quaternion.setFromAxisAngle(new Vec3(0, 1, 0), this.yaw),
      (this.body.aabbNeedsUpdate = true));
  }
  observe(van) {
    const dx = van.position.x - this.x,
      dz = van.position.z - this.z,
      dist = hypot(dx, dz),
      facing = (-dx * sin(this.yaw) - dz * cos(this.yaw)) / Math.max(0.1, dist),
      inCover = this.terrain.cover(van.position.x, van.position.z),
      offRoad =
        nearestRoadPoint(van.position.x, van.position.z, this.road).d > 6,
      inCone = facing > cos(0.51),
      dark = !van.beam && !van.engine && van.speed < 1.3,
      baseRange =
        (inCone ? 32 : 8) +
        (van.beam === 2 ? 58 : van.beam === 1 ? 36 : 0) +
        (van.engine ? 9 : 0),
      range =
        dark && (inCover || offRoad)
          ? 4.1
          : baseRange * (inCover ? 0.53 : 1) * (offRoad ? 0.82 : 1),
      hearRange = van.engine ? 13 + van.speed * 0.28 : 2.8,
      visible =
        dist < range &&
        !this.terrain.obscured(this.x, this.z, van.position.x, van.position.z),
      rate =
        (visible
          ? (0.066 +
              0.2 * van.beam +
              (van.engine ? 0.095 : 0) +
              (inCone ? 0.115 : 0)) *
            (1 - (0.47 * dist) / range)
          : 0) + (dist < hearRange ? 0.114 : 0);
    return {
      dist: dist,
      rate: rate,
      cover: inCover,
      offRoad: offRoad,
      cone: inCone,
      visible: visible,
      dark: dark,
      along: facing * dist,
      heard: dist < hearRange,
    };
  }
  pursue() {
    ((this.alert = 1),
      (this.mode = "pursuit"),
      (this.lost = 0),
      (this.track = null));
  }
  release() {
    ((this.mode = "return"),
      (this.alert = 0),
      (this.intercept = 0),
      (this.lost = 0));
  }
  step(van, dt) {
    if (this.mode === "standby") return;
    const view = this.observe(van);
    ((this.view = view),
      (this.sees = view.visible),
      (this.alert = clamp(this.alert + dt * (view.rate || -0.14), 0, 1)),
      this.mode === "patrol" && this.alert >= 1 && this.pursue());
    const overtaken =
      this.mode === "pursuit" &&
      !this.guard &&
      view.along > -4 &&
      van.speed > 4 &&
      van.body.velocity.x * sin(this.yaw) +
        van.body.velocity.z * cos(this.yaw) >
        3;
    if (this.mode === "patrol" || overtaken) {
      ((this.roadPos += this.direction * 10.6 * dt),
        (this.roadPos < this.start || this.roadPos > this.end) &&
          ((this.direction *= -1),
          (this.roadPos = clamp(this.roadPos, this.start, this.end))));
      const here = pointOnRoad(this.road, this.roadPos),
        ahead = pointOnRoad(this.road, this.roadPos + this.direction * 4),
        targetYaw = atan2(here.x - ahead.x, here.z - ahead.z);
      ((this.yaw += clamp(
        atan2(sin(targetYaw - this.yaw), cos(targetYaw - this.yaw)),
        -2.9 * dt,
        2.9 * dt,
      )),
        (this.x = here.x + cos(this.yaw) * 2.25),
        (this.z = here.z - sin(this.yaw) * 2.25));
    } else {
      const vanPos = van.position,
        dist = view.dist;
      (view.visible || view.heard || !this.track) &&
        (this.track = {
          x: vanPos.x + van.body.velocity.x * 0.42,
          z: vanPos.z + van.body.velocity.z * 0.42,
        });
      let { x: tx, z: tz } = this.track;
      if (this.mode === "return")
        if (this.guard) {
          if (
            ((tx = CHECKPOINT[0] + 7.7),
            (tz = CHECKPOINT[1] + 23),
            hypot(tx - this.x, tz - this.z) < 1.6)
          ) {
            ((this.mode = "standby"), (this.yaw = 0.38), this.sync());
            return;
          }
        } else {
          const nearest = nearestRoadPoint(this.x, this.z, this.road);
          this.roadPos = clamp(nearest.s, this.start, this.end);
          const point = pointOnRoad(this.road, this.roadPos);
          ((tx = point.x),
            (tz = point.z),
            hypot(tx - this.x, tz - this.z) < 3 &&
              ((this.mode = "patrol"), (this.alert = 0)));
        }
      if (
        (tz - CHECKPOINT[1]) * (this.z - CHECKPOINT[1]) < 0 &&
        abs(this.x - CHECKPOINT[0]) < 23 &&
        abs(this.z - CHECKPOINT[1]) < 32
      ) {
        const side = Math.sign(this.z - CHECKPOINT[1]);
        ((tx = CHECKPOINT[0]),
          (tz = CHECKPOINT[1] + side * (abs(this.x - tx) > 3.3 ? 6 : -5)));
      }
      const dx = tx - this.x,
        dz = tz - this.z;
      let heading = atan2(-dx, -dz);
      const probeX = this.x - 4 * sin(heading),
        probeZ = this.z - 4 * cos(heading);
      for (const tree of this.terrain.trees)
        if (!(
          abs(tree.x - probeX) > 2.4 ||
          hypot(tree.x - probeX, tree.z - probeZ) > 2.4
        )) {
          heading +=
            ((tree.x - this.x) * cos(heading) -
              (tree.z - this.z) * sin(heading) >
            0
              ? 1
              : -1) * 0.89;
          break;
        }
      let turn = atan2(sin(heading - this.yaw), cos(heading - this.yaw));
      this.yaw += clamp(turn, -dt * 2.25, dt * 2.25);
      const speed =
        clamp(this.terrain.ground(this.x, this.z).grip * 18, 4, 17) *
        (abs(turn) > 1.2 ? 0.16 : 1);
      let nextX = this.x - sin(this.yaw) * speed * dt,
        nextZ = this.z - cos(this.yaw) * speed * dt;
      ((this.mode === "return" || (dist > 6.1 && hypot(dx, dz) > 1.5)) &&
        (this.terrain.blocks.some(
          (block) =>
            abs(nextX - block.x) < block.w / 2 + 0.83 &&
            abs(nextZ - block.z) < block.l / 2 + 0.83,
        ) ||
          ((this.x = nextX), (this.z = nextZ))),
        this.mode === "pursuit" &&
          ((this.intercept = clamp(
            this.intercept +
              (dist < 8 && van.speed < 1.85 && (view.visible || view.heard)
                ? dt
                : -dt * 0.84),
            0,
            3,
          )),
          (this.lost =
            (!view.visible && !view.heard) || dist > 104 ? this.lost + dt : 0),
          this.lost > 4.6 && this.release()));
    }
    this.sync();
  }
}

export { PatrolCar };
