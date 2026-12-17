/*
 * Режим «пішки»: водії-персонажі, рух героя, стрибки, зіткнення з об'єктами, камера.
 */
import { CHECKPOINT, DEPOTS, surfaceAt, WORLD_GRID } from "./map.js";
import { WALK } from "./config.js";
import { Gate } from "./checkpoint.js";

const DRIVERS = [
  { name: "Степан", style: 0 },
  { name: "Мирон", style: 1 },
  { name: "Богдан", style: 2 },
];

const { sin, cos, hypot, atan2, abs, max, min } = Math;

const lerpAngle = (from, to, k) =>
  from + atan2(sin(to - from), cos(to - from)) * k;

const HERO_RADIUS = 0.34;

const boxDistance = (x, z, halfW, halfL) =>
  hypot(max(abs(x) - halfW, 0), max(abs(z) - halfL, 0));

function toLocal(point, origin, yaw) {
  const dx = point.x - origin.x;
  const dz = point.z - origin.z;
  return [dx * cos(yaw) - dz * sin(yaw), dz * cos(yaw) + dx * sin(yaw)];
}

function localToWorld(body, side, forward) {
  const yaw = body.yaw;
  return {
    x: body.position.x + side * cos(yaw) + forward * sin(yaw),
    z: body.position.z + forward * cos(yaw) - side * sin(yaw),
  };
}

function createHero(id) {
  return {
    id: id,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pace: 0,
    step: 0,
    wave: 0,
    vy: 0,
    jump: 0,
    land: 0,
  };
}

class WalkMode {
  constructor(trip, driverId) {
    this.trip = trip;
    this.terrain = trip.terrain;
    this.hero = createHero(driverId);
    this.camera = 0.29;
    this.pitch = 0.215;
    this.distance = 4.55;
    this.torch = false;
    this.props = [];
    for (const depot of DEPOTS) {
      this.props.push({
        x: depot.x - 4.27,
        z: depot.z - 2.155,
        w: 2.34,
        l: 4.82,
        h: 1.13,
      });
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        this.props.push({
          x: CHECKPOINT[0] + side * (4.45 + i * 0.13),
          z: CHECKPOINT[1] + 3 + i * 1.94,
          w: 0.56,
          l: 0.75,
          h: 0.71,
        });
      }
    }
    this.solids = [...this.terrain.blocks, ...this.props];
    this.vx = 0;
    this.vz = 0;
    this.place(true);
  }

  get distanceToVan() {
    const [lx, lz] = toLocal(
      this.hero,
      this.trip.van.position,
      this.trip.van.yaw,
    );
    return boxDistance(lx, lz, 1.09, 2.48);
  }

  get canBoard() {
    const van = this.trip.van;
    if (
      this.distanceToVan > WALK.boardDistance ||
      this.hero.jump > 0.07 ||
      abs(this.hero.y - van.position.y) > 2.65
    ) {
      return false;
    }
    for (let step = 1; step <= 6; step++) {
      const x = this.hero.x + ((van.position.x - this.hero.x) * step) / 7;
      const z = this.hero.z + ((van.position.z - this.hero.z) * step) / 7;
      if (
        this.solids.some(
          (solid) =>
            abs(x - solid.x) < solid.w / 2 && abs(z - solid.z) < solid.l / 2,
        )
      ) {
        return false;
      }
    }
    return true;
  }

  get floor() {
    return surfaceAt(this.hero.x, this.hero.z);
  }

  refreshTrees() {
    if (!(
      this.origin &&
      hypot(this.hero.x - this.origin.x, this.hero.z - this.origin.z) < 7
    )) {
      this.origin = { x: this.hero.x, z: this.hero.z };
      this.trunks = this.terrain.trees.filter(
        (tree) =>
          abs(tree.x - this.hero.x) < 32 && abs(tree.z - this.hero.z) < 32,
      );
    }
  }

  blocked(x, z, jumpHeight = 0) {
    if (abs(x) > WORLD_GRID.x - 1.6 || abs(z) > WORLD_GRID.z - 1.6) {
      return true;
    }
    const van = this.trip.van;
    const [lx, lz] = toLocal({ x: x, z: z }, van.position, van.yaw);
    if (boxDistance(lx, lz, 1.1, 2.58) < HERO_RADIUS) {
      return true;
    }
    for (const solid of this.solids) {
      if (
        !(
          abs(x - solid.x) > solid.w * 0.5 + HERO_RADIUS ||
          abs(z - solid.z) > solid.l * 0.5 + HERO_RADIUS ||
          jumpHeight > solid.h + 0.06
        ) &&
        boxDistance(x - solid.x, z - solid.z, solid.w * 0.5, solid.l * 0.5) <
          HERO_RADIUS
      ) {
        return true;
      }
    }
    if (
      this.trip.gate === Gate.CLOSED &&
      abs(z - CHECKPOINT[1]) < 0.48 &&
      abs(x - CHECKPOINT[0]) < 5.27
    ) {
      return true;
    }
    for (const trunk of this.trunks) {
      if (
        abs(x - trunk.x) < 1 &&
        hypot(trunk.x - x, trunk.z - z) < trunk.r + HERO_RADIUS
      ) {
        return true;
      }
    }
    for (const unit of this.trip.units) {
      if (abs(x - unit.x) > 3.4 || abs(z - unit.z) > 3.4) {
        continue;
      }
      const [lx, lz] = toLocal({ x: x, z: z }, unit, unit.yaw);
      if (boxDistance(lx, lz, 0.99, 2.18) < HERO_RADIUS) {
        return true;
      }
    }
    return false;
  }

  stop() {
    this.vx = this.vz = 0;
    this.hero.pace = 0;
  }

  place(initial = false) {
    const van = this.trip.van;
    this.origin = null;
    Object.assign(this.hero, { x: van.position.x, z: van.position.z });
    this.refreshTrees();
    const spots = initial ? [[2.57, -0.84]] : [[-2, -1.24]];
    for (const side of [-1, 1]) {
      for (const dist of [1.7, 2.65]) {
        for (const offset of [-1.5, 0, 1.7, 3.32, -3.32]) {
          spots.push([dist * side, offset]);
        }
      }
    }
    spots.push([0, 3.53], [0, -3.53]);
    for (const [side, forward] of spots) {
      const pos = localToWorld(van, side, forward);
      if (
        boxDistance(side, forward, 1.09, 2.48) > 1.9 ||
        this.blocked(pos.x, pos.z)
      ) {
        continue;
      }
      const groundY = this.terrain.height(pos.x, pos.z);
      if (
        !(abs(groundY - van.position.y) > 2.45) &&
        ((this.camera = van.yaw + (initial ? 0.29 : side > 0 ? 0.33 : -0.33)),
        Object.assign(this.hero, {
          x: pos.x,
          z: pos.z,
          y: groundY,
          yaw: this.camera,
          step: 0,
          jump: 0,
          vy: 0,
          land: 0,
          wave: 0,
        }),
        !!this.canBoard)
      ) {
        this.stop();
        this.torch = false;
        this.pitch = 0.215;
        return true;
      }
    }
    return false;
  }

  handle(action) {
    const hero = this.hero;
    if (action === "hand" && hero.jump === 0) {
      hero.vy = WALK.jumpSpeed;
    }
    if (action === "horn") {
      hero.wave = 1.65;
    }
    if (action === "view") {
      this.camera += Math.PI;
    }
    if (action === "lights") {
      this.torch = !this.torch;
    }
    if (this.torch) {
      hero.yaw = this.camera + Math.PI;
    }
  }

  move(hero, dx, dz, dt) {
    const oldX = hero.x;
    const oldZ = hero.z;
    const groundY = this.terrain.height(hero.x, hero.z);
    if (
      !this.blocked(hero.x + dx, hero.z, hero.jump) &&
      this.terrain.height(hero.x + dx, hero.z) - groundY < 0.14
    ) {
      hero.x += dx;
    }
    if (
      !this.blocked(hero.x, hero.z + dz, hero.jump) &&
      this.terrain.height(hero.x, hero.z + dz) - groundY < 0.14
    ) {
      hero.z += dz;
    }
    const moved = hypot(hero.x - oldX, hero.z - oldZ);
    hero.pace += (moved / dt - hero.pace) * min(1, dt * 15);
    if (this.torch) {
      hero.yaw = this.camera + Math.PI;
    } else if (moved > 1e-5) {
      hero.yaw = lerpAngle(
        hero.yaw,
        atan2(hero.x - oldX, hero.z - oldZ),
        min(1, dt * 17),
      );
    }
    if (hero.jump === 0) {
      hero.step +=
        moved *
        4.56 *
        (this.torch &&
        (hero.x - oldX) * sin(hero.yaw) + (hero.z - oldZ) * cos(hero.yaw) < 0
          ? -1
          : 1);
    }
    hero.land = max(0, hero.land - dt * 4.6);
    if (hero.vy || hero.jump) {
      hero.vy -= WALK.gravity * dt;
      hero.jump += hero.vy * dt;
      if (hero.jump <= 0) {
        hero.jump = 0;
        hero.vy = 0;
        hero.land = 1;
      }
    }
    hero.y = this.terrain.height(hero.x, hero.z) + hero.jump;
    hero.wave = max(0, hero.wave - dt);
  }

  step(isDown, dt) {
    this.refreshTrees();
    const hero = this.hero;
    const camYaw = this.camera;
    const strafe = Number(isDown("right")) - Number(isDown("left"));
    const forward = Number(isDown("reverse")) - Number(isDown("throttle"));
    if (!strafe && !forward) {
      this.stop();
    } else {
      const speed =
        ((isDown("low") ? WALK.runSpeed : WALK.speed) *
          (this.floor === "mud" ? WALK.mudFactor : 1)) /
        max(1, hypot(strafe, forward));
      this.vx = (strafe * cos(camYaw) + forward * sin(camYaw)) * speed;
      this.vz = (-strafe * sin(camYaw) + forward * cos(camYaw)) * speed;
    }
    this.move(hero, this.vx * dt, this.vz * dt, dt);
  }
}

function setModelYaw(model, yaw) {
  model.rotation.y = yaw + Math.PI;
}

export { DRIVERS, setModelYaw, WalkMode };
