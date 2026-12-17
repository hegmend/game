/*
 * 3D-моделі транспорту: фургон (кабіна, колеса, ящики), поліцейська машина, бризки з-під коліс.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  PointLight,
  Points,
  PointsMaterial,
  TorusGeometry,
} from "three";
import { seededRandom } from "../game/utils.js";
import { WHEEL_RADIUS } from "../game/van.js";
import {
  addBox,
  addCylinder,
  addGlow,
  addGroup,
  addSign,
  addSphere,
  addSpotlight,
  getMaterial,
} from "./meshes.js";

const COLOR_TIRE = 1317158,
  COLOR_STEEL = 9607073,
  COLOR_VAN = 14902822,
  COLOR_CAB = 16047790,
  PI = Math.PI;

function createWheel(parent, side) {
  const wheel = addGroup(parent),
    addDisc = (x, size, width, color) => {
      const disc = addCylinder(wheel, color, x, 0, 0, size, width, size);
      disc.rotation.z = PI / 2;
    };
  (addDisc(0, WHEEL_RADIUS * 2, 0.287, COLOR_TIRE),
    addDisc(side * 0.15, 0.55, 0.043, COLOR_STEEL),
    addDisc(side * 0.186, 0.33, 0.059, 3555412),
    addDisc(side * 0.226, 0.152, 0.038, 12696489));
  for (let i = 0; i < 6; i++) {
    const angle = (i * PI) / 3,
      nut = addCylinder(
        wheel,
        COLOR_TIRE,
        side * 0.178,
        0.213 * Math.sin(angle),
        0.213 * Math.cos(angle),
        0.072,
        0.018,
        0.072,
      );
    nut.rotation.z = PI / 2;
  }
  for (let i = 0; i < 12; i++) {
    const angle = (i * PI) / 6;
    addBox(
      wheel,
      2500658,
      0,
      0.395 * Math.sin(angle),
      0.395 * Math.cos(angle),
      0.31,
      0.123,
      0.039,
    ).rotation.x = -angle;
  }
  return wheel;
}

function createDashboardDuck(parent) {
  const duck = addGroup(parent, 0.34, 0.627, -1.986);
  (addSphere(duck, COLOR_CAB, 0, 0.034, 0, 0.177, 0.122, 0.144),
    addCylinder(duck, COLOR_CAB, 0.039, 0.12, 0.012, 0.065, 0.154, 0.061),
    addSphere(duck, 16776413, 0.04, 0.2, 0.011, 0.109, 0.1, 0.102),
    addSphere(duck, 16750364, 0.04, 0.186, 0.079, 0.075, 0.04, 0.072));
  for (let side of [-1, 1])
    addSphere(
      duck,
      COLOR_TIRE,
      0.04 + side * 0.029,
      0.213,
      0.051,
      0.016,
      0.019,
      0.016,
    );
  return duck;
}

function createCabInterior(parent) {
  const cab = addGroup(parent);
  (addBox(cab, 2567227, 0, 0.458, -2.03, 1.95, 0.267, 0.48),
    addBox(cab, 3818069, 0, 0.591, -2.063, 1.97, 0.047, 0.427),
    addBox(cab, 1252395, -0.49, 0.514, -1.754, 0.693, 0.239, 0.12));
  for (const side of [-1, 1]) {
    const gauge = addCylinder(
      cab,
      10136482,
      -0.49 + side * 0.163,
      0.536,
      -1.678,
      0.18,
      0.026,
      0.18,
      true,
    );
    ((gauge.rotation.x = PI / 2),
      (addCylinder(
        cab,
        1581612,
        -0.49 + side * 0.163,
        0.536,
        -1.658,
        0.162,
        0.03,
        0.162,
      ).rotation.x = PI / 2));
    for (let i = 0; i < 9; i++) {
      const angle = (i - 4) * 0.567;
      addBox(
        cab,
        16632954,
        -0.49 + side * 0.163 + 0.064 * Math.sin(angle),
        0.536 + 0.064 * Math.cos(angle),
        -1.637,
        0.005,
        0.018,
        0.006,
        true,
      ).rotation.z = -angle;
    }
  }
  const needle = addGroup(cab, -0.653, 0.536, -1.629);
  addBox(needle, 16735801, 0, 0.032, 0, 0.008, 0.067, 0.006, true);
  const wheelPivot = addGroup(cab, -0.49, 0.517, -1.414);
  wheelPivot.rotation.x = -0.55;
  const steeringWheel = addGroup(wheelPivot);
  (steeringWheel.add(
    new Mesh(new TorusGeometry(0.23, 0.023, 8, 24), getMaterial(COLOR_TIRE)),
  ),
    addBox(steeringWheel, COLOR_TIRE, 0, 0, 0, 0.453, 0.045, 0.035),
    addBox(steeringWheel, COLOR_TIRE, 0, -0.12, 0, 0.052, 0.23, 0.033),
    addSphere(steeringWheel, 3490389, 0, 0, 0, 0.15, 0.107, 0.055));
  const duck = createDashboardDuck(cab);
  for (const side of [-1, 1])
    (addBox(cab, 2370617, side * 0.5, 0.29, -0.81, 0.698, 0.894, 0.225),
      addBox(cab, COLOR_TIRE, side * 0.5, 0.824, -0.81, 0.447, 0.267, 0.215));
  return { turn: steeringWheel, needle: needle, duck: duck };
}

function createCrate(parent, crate) {
  const box = addGroup(parent, crate.pos.x, crate.pos.y, crate.pos.z);
  addBox(box, crate.color, 0, 0, 0, 0.82, 0.77, 0.811);
  for (let side of [-1, 1])
    (addBox(box, 6310969, 0.299 * side, 0, 0, 0.056, 0.79, 0.833),
      addBox(box, 11897688, 0, 0.335 * side, 0, 0.842, 0.081, 0.837));
  addBox(box, 15919305, 0.043, 0.015, 0.414, 0.26, 0.18, 0.019);
  for (let i = 0; i < 4; i++)
    addBox(box, 4206903, 0.006 + i * 0.036, 0.023, 0.43, 0.021, 0.112, 0.011);
  addBox(box, crate.legal ? 4023398 : 9185326, 0, 0.395, 0, 0.189, 0.018, 0.81);
}

function createVan(scene) {
  const root = addGroup(scene),
    body = addGroup(root),
    cargo = addGroup(body),
    wheels = [-1, 1, -1, 1].map((side) => createWheel(root, side)),
    shadow = new Mesh(
      new CircleGeometry(1, 24),
      new MeshBasicMaterial({
        color: 592156,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
  (shadow.scale.set(1.42, 2.96, 1),
    (shadow.rotation.x = -PI / 2),
    root.add(shadow),
    addBox(body, COLOR_TIRE, 0, -0.267, 0, 1.87, 0.36, 4.74),
    addBox(body, COLOR_VAN, 0, -0.084, 0, 2.064, 0.302, 4.846),
    addBox(body, 6701876, 0, 0.012, 0.865, 1.998, 0.066, 2.945),
    addBox(body, COLOR_VAN, 0, 0.17, -1.545, 2.13, 0.683, 1.812),
    addBox(body, COLOR_CAB, 0, 1.389, -1.401, 2.14, 0.163, 1.986),
    addBox(body, 9519916, 0, 0.695, -0.526, 2.034, 1.32, 0.092),
    addBox(body, COLOR_TIRE, 0, 0.914, -0.456, 1.48, 0.546, 0.079),
    addBox(body, 2373964, 0, 0.919, -0.397, 1.331, 0.466, 0.057),
    addBox(body, COLOR_CAB, 0, 0.386, -2.465, 2.122, 0.179, 0.049));
  const glass = new MeshPhongMaterial({
      color: 6397890,
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
      shininess: 84,
    }),
    windshield = addBox(body, glass, 0, 0.916, -2.233, 1.957, 0.888, 0.028);
  ((windshield.rotation.x = 0.201),
    addBox(body, COLOR_VAN, 0, 0.483, -2.341, 2.078, 0.088, 0.241),
    addBox(body, COLOR_TIRE, 0, 0.008, -2.471, 1.067, 0.444, 0.074));
  for (let i = 0; i < 5; i++)
    addBox(body, 5527908, 0, -0.151 + i * 0.076, -2.527, 0.97, 0.021, 0.039);
  (addBox(body, 3158594, 0, -0.339, -2.524, 2.272, 0.184, 0.227),
    addBox(body, 3356484, 0, -0.325, 2.481, 2.255, 0.186, 0.183),
    addSign(
      body,
      0,
      -0.281,
      2.586,
      0.72,
      0.163,
      "АС 3428 НР",
      0,
      "#e4e4c7",
      "#142233",
    ),
    addSign(
      body,
      0,
      -0.318,
      -2.643,
      0.698,
      0.158,
      "АС 3428 НР",
      PI,
      "#e4e4c7",
      "#142233",
    ));
  const headlights = [],
    taillights = [],
    lampLenses = [],
    headGlows = [];
  for (const side of [-1, 1]) {
    ((addBox(
      body,
      COLOR_VAN,
      side * 1.008,
      0.879,
      -2.223,
      0.113,
      0.937,
      0.113,
    ).rotation.x = 0.2),
      addBox(body, COLOR_CAB, side * 1.016, 0.909, -0.739, 0.114, 0.92, 0.206),
      addBox(body, glass, side * 1.02, 0.939, -1.444, 0.029, 0.827, 1.235),
      addBox(body, COLOR_CAB, side * 1.066, 0.386, -1.545, 0.041, 0.18, 1.806),
      addBox(body, COLOR_TIRE, side * 1.103, 0.313, -0.97, 0.054, 0.047, 0.217),
      addBox(
        body,
        COLOR_TIRE,
        side * 1.159,
        0.662,
        -1.999,
        0.384,
        0.047,
        0.055,
      ),
      addBox(
        body,
        COLOR_TIRE,
        side * 1.316,
        0.792,
        -1.997,
        0.184,
        0.343,
        0.078,
      ),
      addBox(
        body,
        COLOR_STEEL,
        side * 1.318,
        0.789,
        -1.947,
        0.158,
        0.294,
        0.024,
      ),
      addBox(body, COLOR_VAN, side * 1.016, 0.462, 0.959, 0.113, 0.95, 2.884));
    for (let i = 0; i < 4; i++)
      addBox(
        body,
        10044966,
        side * 1.076,
        0.168 + i * 0.149,
        0.949,
        0.029,
        0.04,
        2.739,
      );
    addBox(body, COLOR_CAB, side * 1.046, 0.932, 0.965, 0.128, 0.084, 2.965);
    for (let z of [-0.41, 0.94, 2.313])
      addBox(body, 3420993, side * 1.083, 0.465, z, 0.044, 0.952, 0.06);
    for (let z of [-1.54, 1.54]) {
      addBox(body, COLOR_TIRE, side * 1.054, -0.107, z, 0.144, 0.246, 0.97);
      for (let dir of [-1, 1])
        addBox(
          body,
          2828596,
          side * 1.052,
          -0.214,
          z + dir * 0.485,
          0.151,
          0.159,
          0.244,
        ).rotation.x = -dir * 0.89;
      addBox(body, 2368305, side * 0.91, -0.492, z + 0.52, 0.393, 0.384, 0.054);
    }
    (addBox(body, COLOR_TIRE, side * 0.787, 0.044, -2.482, 0.46, 0.456, 0.093),
      (addCylinder(
        body,
        COLOR_STEEL,
        side * 0.788,
        0.045,
        -2.551,
        0.39,
        0.083,
        0.39,
      ).rotation.x = PI / 2));
    const lens = addCylinder(
      body,
      16772014,
      side * 0.788,
      0.045,
      -2.603,
      0.323,
      0.053,
      0.323,
      true,
    );
    ((lens.rotation.x = PI / 2),
      lampLenses.push(lens),
      addBox(
        body,
        16746789,
        side * 0.99,
        0.297,
        -2.506,
        0.141,
        0.097,
        0.1,
        true,
      ));
    const headlight = addSpotlight(
      body,
      0.799 * side,
      0.03,
      -2.642,
      16764297,
      0.34,
      39,
      236,
    );
    (headGlows.push(addGlow(body, side * 0.789, 0.07, -2.71, 1.63, 16759381)),
      headlights.push(headlight),
      addBox(body, COLOR_TIRE, side * 0.924, 0.216, 2.438, 0.286, 0.51, 0.092),
      addBox(
        body,
        16749350,
        side * 0.928,
        0.369,
        2.499,
        0.217,
        0.102,
        0.057,
        true,
      ));
    const stopLamp = addBox(
        body,
        16727089,
        side * 0.928,
        0.171,
        2.494,
        0.213,
        0.246,
        0.062,
        true,
      ),
      stopGlow = addGlow(body, side * 0.928, 0.186, 2.584, 1.4, 16725027);
    (taillights.push({ stop: stopLamp, glow: stopGlow }),
      addBox(
        body,
        16756561,
        side * 0.941,
        1.479,
        -2.092,
        0.121,
        0.051,
        0.13,
        true,
      ),
      addBox(body, COLOR_TIRE, side * 0.46, 1.539, -1.399, 0.077, 0.125, 1.88));
  }
  for (const z of [-2.21, -1.4, -0.623])
    addBox(body, 2631736, 0, 1.62, z, 2.12, 0.068, 0.069);
  (addBox(body, COLOR_VAN, 0, 0.356, 2.364, 2.03, 0.688, 0.126),
    addBox(body, COLOR_CAB, 0, 0.631, 2.437, 1.97, 0.111, 0.048),
    addSign(
      body,
      0,
      0.33,
      2.444,
      1.102,
      0.305,
      "ВАНТАЖ",
      0,
      "#bc5625",
      "#ffdba4",
    ));
  const rand = seededRandom(173);
  for (let i = 0; i < 41; i++) {
    const z = rand() * 4.4 - 2.2;
    addBox(
      body,
      9193518,
      (i % 2 ? 1 : -1) * 1.084,
      rand() * 0.226,
      z,
      0.014,
      0.039 + rand() * 0.064,
      0.09 + rand() * 0.147,
    ).rotation.x = rand() * 0.71;
  }
  const cab = createCabInterior(body),
    reverseLight = new PointLight(16719123, 2, 3, 1.4);
  (reverseLight.position.set(0, -0.056, 2.72), body.add(reverseLight));
  let shownLoad = null;
  function showCargo(load) {
    shownLoad !== load &&
      ((shownLoad = load),
      cargo.clear(),
      load.crates.forEach((crate) => createCrate(cargo, crate)));
  }
  function update(van, terrain, load, depot, inCabin, honk) {
    showCargo(load);
    const yaw = van?.yaw || 0;
    van
      ? (body.quaternion.copy(van.body.quaternion),
        body.position
          .copy(van.offset)
          .multiplyScalar(-1)
          .applyQuaternion(body.quaternion)
          .add(van.position),
        van.car.wheelInfos.forEach((wheel, i) => {
          (wheels[i].position.copy(wheel.worldTransform.position),
            wheels[i].quaternion.copy(wheel.worldTransform.quaternion));
        }))
      : (body.position.set(
          depot.x,
          terrain.height(depot.x, depot.z) + 0.914 - load.kg * 6e-5,
          depot.z,
        ),
        body.rotation.set(0, 0, -load.com.x * 0.12),
        wheels.forEach((wheel, i) => {
          (wheel.position.set(
            depot.x + (i % 2 ? 0.936 : -0.936),
            terrain.height(depot.x, depot.z) + WHEEL_RADIUS,
            depot.z + (i < 2 ? -1.54 : 1.54),
          ),
            wheel.rotation.set(0, i < 2 ? -0.22 : 0, 0));
        }));
    const pos = body.position;
    (shadow.position.set(pos.x, terrain.height(pos.x, pos.z) + 0.033, pos.z),
      shadow.rotation.set(-PI / 2, 0, yaw, "YXZ"));
    const beam = van ? van.beam : 1,
      highBeam = beam === 2;
    headlights.forEach((headlight, i) => {
      ((headlight.lamp.rotation.x = highBeam ? -0.079 : -0.157),
        (headlight.lamp.rotation.y = i ? -0.026 : 0.026),
        headlight.tune(
          highBeam ? 74 : 38,
          highBeam ? 0.243 : 0.365,
          beam ? (highBeam ? 588 : 251) : 0,
          highBeam ? 0.082 : 0.055,
        ),
        (headGlows[i].visible = !!beam),
        (lampLenses[i].material = getMaterial(
          beam ? 16772540 : 8025965,
          true,
        )));
    });
    const braking = !!(van != null && van.braking);
    (taillights.forEach(({ stop: stop, glow: glow }) => {
      ((stop.material = getMaterial(
        braking ? 16734539 : beam ? 15151654 : 6627625,
        true,
      )),
        (glow.material.opacity = braking ? 1 : beam ? 0.51 : 0.04),
        glow.scale.setScalar(braking ? 2.18 : 1.18));
    }),
      (reverseLight.intensity = braking ? 7.6 : beam ? 1.44 : 0),
      (cab.turn.rotation.z = (van?.steer || 0) * 4.2),
      (cab.needle.rotation.z = 2.34 - (van?.speed || 0) * 0.149),
      (cab.duck.rotation.z = honk ? Math.sin(honk * 31) * 0.48 : 0),
      (windshield.visible = !inCabin));
  }
  return { root: root, body: body, update: update };
}

function createPoliceCar(scene) {
  const car = addGroup(scene);
  (addBox(car, 13950176, 0, 0.78, 0, 1.98, 0.782, 4.32),
    addBox(car, 2186662, 0, 0.841, 0, 2.018, 0.289, 4.352),
    addBox(car, 2373970, 0, 1.336, 0.078, 1.821, 0.668, 2.53),
    addBox(car, 14474468, 0, 1.713, 0.05, 1.882, 0.12, 2.528));
  const beacons = [];
  for (let side of [-1, 1]) {
    for (let axle of [-1, 1])
      addCylinder(
        car,
        2237494,
        side * 0.924,
        0.392,
        axle * 1.333,
        0.79,
        0.256,
        0.79,
      ).rotation.z = Math.PI / 2;
    (addBox(
      car,
      16773836,
      side * 0.691,
      0.912,
      -2.195,
      0.461,
      0.196,
      0.124,
      true,
    ),
      addBox(
        car,
        16724279,
        side * 0.691,
        0.912,
        2.195,
        0.47,
        0.164,
        0.114,
        true,
      ));
    let color = side < 0 ? 16717108 : 2460415;
    (addBox(car, color, side * 0.46, 1.858, 0, 0.736, 0.204, 0.336, true),
      beacons.push(addGlow(car, side * 0.46, 1.994, 0, 4.6, color)));
  }
  const headlight = addSpotlight(
    car,
    0,
    0.975,
    -2.24,
    12966655,
    0.51,
    53,
    496,
    0.127,
  );
  headlight.lamp.rotation.x = -0.137;
  const flasher = new PointLight(16724787, 25, 12, 1.4);
  return (
    (flasher.position.y = 2.45),
    car.add(flasher),
    (unit, time, terrain) => {
      if (((car.visible = !!unit), !unit)) return;
      car.position.set(unit.x, unit.y, unit.z);
      const dx = Math.sin(unit.yaw) * 1.33,
        dz = Math.cos(unit.yaw) * 1.33,
        pitch = Math.atan(
          (terrain.height(unit.x - dx, unit.z - dz) -
            terrain.height(unit.x + dx, unit.z + dz)) /
            2.66,
        );
      car.rotation.set(pitch, unit.yaw, 0, "YXZ");
      const active = unit.mode !== "standby";
      ((headlight.lamp.visible = active),
        (flasher.intensity = active ? 25 : 0));
      const redPhase = Math.sin(time * (unit.mode === "pursuit" ? 18 : 8)) > 0;
      (flasher.color.set(redPhase ? 16716833 : 2460415),
        beacons.forEach((beacon, i) => {
          beacon.material.opacity =
            active && (i === 0) === redPhase ? 0.98 : 0.045;
        }));
    }
  );
}

function createSpray(scene) {
  const geometry = new BufferGeometry(),
    count = 135,
    positions = new BufferAttribute(new Float32Array(count * 3), 3),
    colors = new BufferAttribute(new Float32Array(count * 3), 3);
  (geometry.setAttribute("position", positions),
    geometry.setAttribute("color", colors));
  const points = new Points(
    geometry,
    new PointsMaterial({
      size: 0.116,
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    }),
  );
  (scene.add(points), (points.frustumCulled = false));
  const particles = Array.from({ length: count }, () => ({ life: 0 })),
    rand = seededRandom(224);
  let next = 0;
  return (van, dt) => {
    if (((points.visible = !!van), !!van)) {
      for (const wheel of van.car.wheelInfos) {
        if (
          !wheel.isInContact ||
          !["mud", "gravel", "grass", "shoulder"].includes(wheel.soil) ||
          (van.speed < 1 && wheel.spinSlip < 0.16) ||
          rand() > dt * (19 + van.speed * 2 + wheel.spinSlip * 31)
        )
          continue;
        const pos = wheel.worldTransform.position,
          particle = particles[next],
          isMud = wheel.soil === "mud";
        (Object.assign(particle, {
          life: rand() * 0.39 + 0.24,
          x: pos.x,
          y: pos.y - 0.27,
          z: pos.z,
          vx: rand() * 2 - 1,
          vy: rand() * (isMud ? 4 : 2.2) + 1,
          vz: rand() * 2 - 1,
        }),
          colors.setXYZ(
            next,
            ...(isMud ? [0.35, 0.19, 0.105] : [0.58, 0.514, 0.45]),
          ),
          (next = (next + 1) % particles.length));
      }
      (particles.forEach((particle, i) => {
        if (particle.life <= 0) {
          positions.setXYZ(i, 0, -500, 0);
          return;
        }
        ((particle.life -= dt),
          (particle.vy -= dt * 7.5),
          (particle.x += particle.vx * dt),
          (particle.y += particle.vy * dt),
          (particle.z += particle.vz * dt),
          positions.setXYZ(i, particle.x, particle.y, particle.z));
      }),
        (positions.needsUpdate = colors.needsUpdate = true));
    }
  };
}

export { createPoliceCar, createSpray, createVan };
