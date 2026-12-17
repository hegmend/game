/*
 * Фізика фургона на основі RaycastVehicle з cannon-es: двигун, кермо, підвіска, колеса, пальне.
 */
import { Body, Box, RaycastVehicle, Vec3 } from "cannon-es";
import { clamp } from "./utils.js";
import { nearestRoadPoint, surfaceAt, SURFACES } from "./map.js";
import { computeInertia } from "./cargo.js";

const FIXED_STEP = 1 / 120,
  WHEEL_RADIUS = 0.414,
  SUSPENSION_REST = 0.454,
  vec3 = (x, y, z) => new Vec3(x, y, z),
  DOWN = vec3(0, -1, 0),
  RIGHT = vec3(1, 0, 0),
  FORWARD = vec3(0, 0, -1),
  UP = vec3(0, 1, 0),
  { abs, min, max } = Math;

class Van {
  constructor(terrain, world, depot, load) {
    ((this.terrain = terrain), (this.world = world), (this.load = load));
    const { mass: mass, com: com } = load;
    this.offset = vec3(com.x, com.y, com.z);
    const body = (this.body = new Body({
      mass: mass,
      linearDamping: 0.018,
      angularDamping: 0.35,
    }));
    (body.addShape(
      new Box(vec3(1.02, 0.858, 2.39)),
      vec3(-com.x, 0.435 - com.y, -com.z),
    ),
      body.addShape(
        new Box(vec3(0.976, 0.181, 2.47)),
        vec3(-com.x, -0.3 - com.y, -com.z),
      ));
    const car = (this.car = new RaycastVehicle({
      chassisBody: body,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    }));
    for (const z of [-1.54, 1.54])
      for (const x of [-0.936, 0.936])
        car.addWheel({
          radius: WHEEL_RADIUS,
          suspensionRestLength: SUSPENSION_REST,
          maxSuspensionTravel: 0.315,
          directionLocal: DOWN,
          axleLocal: RIGHT,
          chassisConnectionPointLocal: vec3(
            x - com.x,
            -0.166 - com.y,
            z - com.z,
          ),
          suspensionStiffness: 40500 / mass,
          dampingCompression: 3680 / mass,
          dampingRelaxation: 4850 / mass,
          maxSuspensionForce: 3e4,
          frictionSlip: 1.02,
          rollInfluence: 0.76,
          forwardAcceleration: 0.5,
          sideAcceleration: 1,
          isFrontWheel: z < 0,
        });
    (car.addToWorld(world),
      body.inertia.set(...computeInertia(load)),
      body.invInertia.set(
        1 / body.inertia.x,
        1 / body.inertia.y,
        1 / body.inertia.z,
      ),
      body.updateInertiaWorld(true),
      (this.engine = true),
      (this.lights = 1),
      (this.fuel = 8),
      (this.temp = 66),
      (this.battery = 86),
      (this.low = false),
      (this.braking = false),
      (this.steer = 0),
      (this.slip = 0),
      (this.throttle = 0),
      (this.cooldown = false),
      (this.gear = 1),
      (this.surface = "asphalt"),
      (this.grip = 1),
      (this.travel = 0),
      (this.impact = 0),
      (this.support = 0),
      (this.speed = 0),
      (this.signed = 0),
      (this.safe = { x: depot.x, z: depot.z, yaw: 0 }),
      this.spawn(this.safe),
      body.addEventListener("collide", (event) => {
        const impactSpeed = abs(event.contact.getImpactVelocityAlongNormal());
        impactSpeed > 4.5 && (this.impact = max(this.impact, impactSpeed));
      }));
  }
  spawn({ x: x, z: z, yaw: yaw }) {
    const body = this.body;
    (body.position.set(x, this.terrain.height(x, z) + 1.18 + this.offset.y, z),
      body.quaternion.setFromAxisAngle(UP, yaw),
      body.velocity.setZero(),
      body.angularVelocity.setZero(),
      body.force.setZero(),
      body.torque.setZero(),
      body.previousPosition.copy(body.position),
      body.previousQuaternion.copy(body.quaternion),
      (body.aabbNeedsUpdate = true),
      body.wakeUp(),
      this.park(),
      this.car.wheelInfos.forEach((wheel, index) => {
        ((wheel.suspensionLength = SUSPENSION_REST),
          (wheel.rotation = 0),
          (wheel.deltaRotation = 0),
          (wheel.engineForce = 0),
          (wheel.brake = 0),
          this.car.updateWheelTransform(index));
      }));
  }
  park() {
    const body = this.body;
    (body.velocity.setZero(),
      body.angularVelocity.setZero(),
      body.force.setZero(),
      body.torque.setZero(),
      (this.steer = this.speed = this.signed = this.throttle = this.slip = 0),
      (this.gear = 1),
      (this.hand = false),
      (this.braking = false),
      (this.low = false),
      (this.brakeUntilRelease = false),
      this.car.wheelInfos.forEach((wheel, index) => {
        ((wheel.spinSlip = 0),
          (wheel.steering = 0),
          (wheel.engineForce = 0),
          (wheel.brake = 0),
          (wheel.deltaRotation = 0));
        const inContact = wheel.isInContact;
        (this.car.updateWheelTransform(index), (wheel.isInContact = inContact));
      }));
  }
  get position() {
    return this.body.position;
  }
  get front() {
    return this.body.quaternion.vmult(FORWARD);
  }
  get yaw() {
    const front = this.front;
    return Math.atan2(-front.x, -front.z);
  }
  get upright() {
    return this.body.quaternion.vmult(UP).y;
  }
  get beam() {
    return this.battery > 0.01 ? this.lights : 0;
  }
  toggleMotor() {
    return this.engine
      ? ((this.engine = false), "Двигун заглушено")
      : this.fuel <= 0
        ? "Бак порожній"
        : this.battery < 4
          ? "Акумулятор розряджено"
          : this.cooldown
            ? "Дочекайся охолодження до 94 °C"
            : ((this.battery -= 3.5), (this.engine = true), "Двигун працює");
  }
  drive(isDown, dt) {
    let body = this.body,
      wheels = this.car.wheelInfos;
    const front = this.front,
      forwardSpeed = body.velocity.dot(front),
      absSpeed = abs(forwardSpeed);
    let steerInput = Number(isDown("left")) - Number(isDown("right"));
    const steerTarget =
      steerInput * (0.104 + 0.465 / (1 + (absSpeed / 10.2) ** 2));
    this.steer += clamp(
      steerTarget - this.steer,
      -dt * (steerInput ? 1.41 : 2.24),
      dt * (steerInput ? 1.41 : 2.24),
    );
    const gas = isDown("throttle"),
      brakeKey = isDown("reverse");
    ((this.low = isDown("low")),
      (this.hand = isDown("hand")),
      brakeKey
        ? (forwardSpeed > 0.18 || gas || this.hand) &&
          (this.brakeUntilRelease = true)
        : (this.brakeUntilRelease = false));
    const brakeHard = this.brakeUntilRelease || (gas && forwardSpeed < -0.18);
    this.braking = brakeHard || this.hand;
    const input = Number(gas) - Number(brakeKey),
      drive = this.engine && !this.braking ? input : 0;
    ((this.braking || !this.engine || drive * this.throttle < 0) &&
      (this.throttle = 0),
      (this.throttle += clamp(drive - this.throttle, -dt * 5, dt * 5)),
      (this.gear = drive < 0 ? -1 : this.low ? 0 : 1));
    const topSpeed = drive < 0 ? 7 : this.low ? 10 : 31,
      maxForce =
        (this.low ? 14100 : 8330) *
        max(0, 1 - (absSpeed / topSpeed) ** 1.6) *
        (this.temp > 108 ? 0.71 : 1),
      engineForce = this.throttle * maxForce,
      grounded = [],
      surfaceVotes = {};
    let slipSum = 0,
      forceSum = 0;
    for (let index = 0; index < 4; index++) {
      const wheel = wheels[index],
        contact = body.pointToWorldFrame(wheel.chassisConnectionPointLocal),
        soil = surfaceAt(contact.x, contact.z),
        surface = SURFACES[soil],
        inMud = soil === "mud",
        isRear = index > 1;
      surfaceVotes[soil] = (surfaceVotes[soil] || 0) + 1;
      let grip = surface.grip * (inMud && this.low ? 1.36 : 1);
      (isRear && this.hand && absSpeed > 7 && (grip *= 0.5),
        (wheel.frictionSlip = grip));
      const load = wheel.raycastResult.hasHit ? wheel.suspensionForce : 0,
        wanted = engineForce * (this.low ? 0.25 : isRear ? 0.365 : 0.135),
        maxTraction = max(0, grip * load),
        applied = clamp(wanted, -maxTraction, maxTraction),
        spin = load && abs(wanted) > 1 ? 1 - abs(applied / wanted) : 0;
      ((slipSum += spin * 0.25), (forceSum += abs(applied)));
      const rolling = load * surface.roll * (inMud && this.low ? 0.78 : 1),
        brakeForce =
          (brakeHard ? 4850 : 0) +
          (this.hand ? (isRear ? 9050 : absSpeed < 7 ? 4e3 : 0) : 0),
        engineBrake =
          this.engine && abs(this.throttle) < 0.06 ? (this.low ? 410 : 135) : 0;
      (this.car.setBrake(
        min(maxTraction, brakeForce + rolling + engineBrake) * dt,
        index,
      ),
        this.car.applyEngineForce(applied, index),
        isRear || this.car.setSteeringValue(this.steer, index),
        (wheel.soil = soil),
        (wheel.spinSlip = spin),
        load > 0 && grounded.push(wheel));
    }
    ((this.support = grounded.length),
      (this.surface = Object.keys(surfaceVotes).sort(
        (a, b) => surfaceVotes[b] - surfaceVotes[a],
      )[0]),
      (this.slip += min(1, dt * 5) * (slipSum - this.slip)));
    const drag = body.velocity.scale(-0.88 * body.velocity.length());
    body.applyForce(drag);
    const uphill = max(0, front.y * Math.sign(forwardSpeed || this.throttle));
    this.resources(dt, uphill, forceSum);
  }
  resources(dt, uphill, force) {
    const absThrottle = abs(this.throttle),
      inMud = this.surface === "mud",
      load =
        absThrottle *
        (0.45 +
          this.load.kg / 1300 +
          uphill * 4.8 +
          this.slip * 1.4 +
          (inMud ? 0.75 : 0) +
          force / 19300);
    this.engine
      ? ((this.fuel = max(
          0,
          this.fuel -
            dt *
              (0.0032 +
                0.0135 * load +
                0.009 * absThrottle * (this.low ? 1 : 0)),
        )),
        (this.battery = min(100, this.battery + dt * 1.24)),
        (this.temp +=
          dt *
          (load * 1.03 +
            0.3 -
            (this.temp - 66) * (0.071 + this.speed * 0.0036))),
        this.temp >= 118 && ((this.cooldown = true), (this.engine = false)),
        this.fuel || (this.engine = false))
      : ((this.battery = max(
          0,
          this.battery - dt * [0, 0.4, 0.88][this.lights],
        )),
        (this.temp = max(22, this.temp - dt * (this.temp - 20) * 0.022)),
        this.temp < 94 && (this.cooldown = false));
  }
  after(dt) {
    const body = this.body;
    if (
      ((this.signed = body.velocity.dot(this.front)),
      (this.speed = Math.hypot(body.velocity.x, body.velocity.z)),
      (this.travel += this.speed * dt),
      this.car.wheelInfos.forEach((wheel, index) => {
        const inContact = wheel.isInContact;
        (inContact &&
          (!this.hand || index < 2) &&
          (wheel.visualAngle =
            (wheel.visualAngle || 0) -
            (this.signed / WHEEL_RADIUS + this.throttle * wheel.spinSlip * 13) *
              dt),
          (wheel.rotation = wheel.visualAngle || 0),
          this.car.updateWheelTransform(index),
          (wheel.isInContact = inContact));
      }),
      this.support >= 3 && this.upright > 0.92 && this.speed > 1)
    ) {
      const road = nearestRoadPoint(body.position.x, body.position.z);
      road.d < 2.4 &&
        this.surface !== "mud" &&
        Math.abs(body.position.z + 236) > 12 &&
        Math.hypot(road.x - this.safe.x, road.z - this.safe.z) > 9 &&
        (this.safe = { x: road.x, z: road.z, yaw: road.yaw });
    }
  }
}

export { FIXED_STEP, Van, WHEEL_RADIUS };
