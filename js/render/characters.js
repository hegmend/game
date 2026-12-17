/*
 * Моделі й анімація людей: персонажі-водії, голова/обличчя/головні убори,
 * камера в пішому режимі та захист камери від проходження крізь перешкоди.
 */
import {
  CircleGeometry,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  TorusGeometry,
  Vector3,
} from "three";
import { clamp } from "../game/utils.js";
import { setModelYaw } from "../game/walk.js";
import {
  addBox,
  addCylinder,
  addGroup,
  addSphere,
  addSpotlight,
  getMaterial,
} from "./meshes.js";

const { PI, sin, cos, min, max } = Math,
  COLOR_NAVY = 1581620,
  COLOR_CREAM = 16775132,
  COLOR_SHADOW = 2104363,
  COLOR_AMBER = 16760648,
  CHARACTER_STYLES = [
    {
      skin: 16756856,
      hair: 7418398,
      shirt: 16743468,
      bib: 2583990,
      trim: 16756793,
      hat: 2114937,
      boot: 7880492,
    },
    {
      skin: 15769973,
      hair: 4530474,
      shirt: 4640172,
      bib: 1790804,
      trim: 15003052,
      hat: 15286585,
      boot: 3876913,
    },
    {
      skin: 16762258,
      hair: 6699822,
      shirt: 16564794,
      bib: 11022134,
      trim: 16767620,
      hat: 3511440,
      boot: 3486539,
    },
  ];

function addTorus(parent, color, x, y, z, radius, tube) {
  const mesh = new Mesh(
    new TorusGeometry(radius, tube, 6, 20),
    getMaterial(color),
  );
  return (mesh.position.set(x, y, z), parent.add(mesh), mesh);
}

function addHeadwear(head, style, colors) {
  if (style === 0)
    (addSphere(head, colors.hat, 0, 0.283, -0.021, 0.99, 0.433, 0.869),
      addCylinder(head, colors.hat, 0, 0.272, 0, 0.976, 0.11, 0.852),
      (addSphere(
        head,
        15560229,
        0,
        0.245,
        0.399,
        0.895,
        0.068,
        0.487,
      ).rotation.x = 0.085),
      addSphere(head, COLOR_AMBER, 0, 0.49, -0.018, 0.118, 0.077, 0.109),
      addBox(head, COLOR_CREAM, 0, 0.351, 0.413, 0.234, 0.127, 0.035),
      addBox(head, 15163689, 0, 0.35, 0.434, 0.122, 0.048, 0.015));
  else if (style === 1) {
    (addSphere(head, colors.hat, 0, 0.3, -0.048, 0.953, 0.567, 0.905),
      addCylinder(head, 10494515, 0, 0.238, 0, 1, 0.159, 0.91));
    for (let i = 0; i < 22; i++) {
      const angle = (2 * PI * i) / 22;
      addSphere(
        head,
        14827842,
        0.475 * sin(angle),
        0.249,
        0.426 * cos(angle),
        0.067,
        0.15,
        0.073,
      );
    }
    addSphere(head, COLOR_CREAM, 0.077, 0.602, -0.078, 0.239, 0.216, 0.23);
  } else {
    (addSphere(head, colors.hat, 0, 0.286, -0.068, 1.03, 0.446, 0.938),
      addBox(head, colors.hat, 0, 0.288, -0.053, 0.971, 0.238, 0.736));
    for (const side of [-1, 1])
      (addSphere(
        head,
        2378580,
        side * 0.481,
        0.094,
        -0.07,
        0.247,
        0.559,
        0.492,
      ),
        addSphere(
          head,
          5617326,
          side * 0.532,
          0.123,
          -0.084,
          0.184,
          0.407,
          0.396,
        ));
    (addSphere(head, 16769976, 0, 0.297, 0.356, 0.949, 0.265, 0.249),
      addBox(head, 12339511, 0, 0.317, 0.491, 0.13, 0.112, 0.027),
      (addBox(
        head,
        COLOR_AMBER,
        0,
        0.317,
        0.51,
        0.068,
        0.067,
        0.017,
      ).rotation.z = PI / 4));
  }
}

function addFace(head, style, colors) {
  (addSphere(head, colors.hair, 0, 0.039, -0.1, 0.96, 0.839, 0.789),
    addSphere(head, colors.skin, 0, -0.028, 0.038, 0.941, 0.773, 0.836),
    addSphere(head, colors.skin, 0, -0.222, 0.118, 0.786, 0.435, 0.683));
  const eyes = [],
    brows = [],
    mouth = addSphere(head, 5513769, 0, -0.29, 0.432, 0.225, 0.109, 0.064);
  addBox(head, COLOR_CREAM, 0.014, -0.271, 0.466, 0.092, 0.046, 0.017);
  for (const side of [-1, 1]) {
    (addSphere(
      head,
      colors.skin,
      side * 0.462,
      -0.075,
      0.017,
      0.184,
      0.254,
      0.178,
    ),
      addSphere(
        head,
        14840664,
        side * 0.475,
        -0.065,
        0.094,
        0.101,
        0.128,
        0.048,
      ),
      addSphere(
        head,
        colors.hair,
        side * 0.422,
        0.041,
        -0.018,
        0.106,
        0.286,
        0.381,
      ),
      addSphere(
        head,
        15958373,
        side * 0.281,
        -0.144,
        0.357,
        0.208,
        0.122,
        0.087,
      ));
    const eye = addGroup(head, side * 0.164, 0.035, 0.418);
    (eyes.push(eye),
      addSphere(eye, 16775657, 0, 0, 0, 0.296, 0.322, 0.172),
      addSphere(
        eye,
        COLOR_NAVY,
        -side * 0.014,
        -0.013,
        0.081,
        0.116,
        0.151,
        0.073,
      ),
      addSphere(
        eye,
        16777215,
        -side * 0.014 - 0.018,
        0.024,
        0.118,
        0.039,
        0.041,
        0.021,
      ),
      style === 1 &&
        addTorus(head, 3154742, side * 0.176, 0.041, 0.49, 0.166, 0.017));
    const brow = addSphere(
      head,
      colors.hair,
      side * 0.176,
      0.184,
      0.441,
      0.226,
      0.065,
      0.063,
    );
    ((brow.rotation.z = side * 0.14), brows.push(brow));
    const mustache = addGroup(head, side * 0.047, -0.172, 0.466);
    ((addSphere(
      mustache,
      colors.hair,
      side * 0.089,
      -0.018,
      0,
      0.322,
      style === 2 ? 0.205 : 0.143,
      0.146,
    ).rotation.z = -side * 0.29),
      (addSphere(
        mustache,
        colors.hair,
        side * 0.209,
        -0.039,
        -0.017,
        0.186,
        0.082,
        0.097,
      ).rotation.z = side * (style === 0 ? 0.49 : -0.69)),
      style === 2 &&
        addSphere(
          head,
          colors.hair,
          side * 0.214,
          -0.312,
          0.32,
          0.252,
          0.241,
          0.184,
        ));
  }
  return (
    style === 1 &&
      addBox(head, COLOR_NAVY, 0, 0.06, 0.491, 0.083, 0.027, 0.026),
    style === 2 &&
      addSphere(head, colors.hair, 0, -0.375, 0.305, 0.49, 0.23, 0.24),
    addSphere(head, 16748900, 0, -0.104, 0.538, 0.249, 0.212, 0.218),
    addSphere(head, 16761236, -0.042, -0.066, 0.628, 0.052, 0.037, 0.019),
    addHeadwear(head, style, colors),
    { eyes: eyes, mouth: mouth, brows: brows }
  );
}

function createCharacter(parent, style) {
  const colors = CHARACTER_STYLES[style],
    root = addGroup(parent),
    body = addGroup(root),
    torso = addGroup(body, 0, 0.585, 0),
    head = addGroup(torso, 0, 0.677, 0.028),
    arms = [],
    legs = [],
    { eyes: eyes, mouth: mouth, brows: brows } = addFace(head, style, colors);
  (addSphere(torso, colors.shirt, 0, 0.089, 0.011, 0.858, 0.805, 0.809),
    addSphere(torso, colors.bib, 0, -0.009, 0.047, 0.925, 0.682, 0.884),
    addSphere(torso, colors.bib, 0, 0.083, 0.071, 0.872, 0.575, 0.855),
    addSphere(torso, 1516857, 0, 0.384, 0, 0.545, 0.183, 0.474),
    addBox(torso, colors.bib, 0, 0.01, 0.483, 0.286, 0.166, 0.038),
    addBox(torso, colors.trim, 0, 0.08, 0.504, 0.284, 0.025, 0.015),
    addBox(torso, COLOR_CREAM, 0.084, 0.021, 0.505, 0.055, 0.04, 0.017));
  for (const side of [-1, 1]) {
    ((addBox(
      torso,
      colors.bib,
      side * 0.22,
      0.269,
      0.293,
      0.102,
      0.316,
      0.079,
    ).rotation.x = -0.62),
      addSphere(
        torso,
        COLOR_AMBER,
        side * 0.22,
        0.179,
        0.39,
        0.073,
        0.074,
        0.037,
      ),
      (addBox(
        torso,
        colors.bib,
        side * 0.17,
        0.25,
        -0.29,
        0.091,
        0.366,
        0.067,
      ).rotation.x = 0.559));
    const arm = addGroup(torso, side * 0.4, 0.234, 0.008);
    (arms.push(arm),
      addSphere(
        arm,
        colors.shirt,
        side * 0.036,
        -0.114,
        0,
        0.219,
        0.315,
        0.243,
      ),
      addCylinder(
        arm,
        colors.trim,
        side * 0.052,
        -0.194,
        0,
        0.218,
        0.07,
        0.242,
      ),
      addSphere(
        arm,
        colors.skin,
        side * 0.062,
        -0.265,
        0.016,
        0.176,
        0.23,
        0.191,
      ),
      addSphere(
        arm,
        style === 1 ? colors.skin : colors.boot,
        side * 0.077,
        -0.364,
        0.045,
        0.222,
        0.226,
        0.24,
      ),
      addSphere(
        arm,
        style === 1 ? colors.skin : colors.boot,
        side * 0.036,
        -0.32,
        0.135,
        0.125,
        0.14,
        0.118,
      ));
    const leg = addGroup(body, side * 0.211, 0.36, -0.015);
    (legs.push(leg),
      addSphere(leg, colors.bib, 0, -0.079, 0, 0.259, 0.345, 0.274),
      addCylinder(leg, colors.boot, 0, -0.202, 0.008, 0.28, 0.15, 0.282),
      addSphere(leg, colors.boot, 0, -0.249, 0.049, 0.296, 0.211, 0.434),
      addSphere(leg, COLOR_SHADOW, 0, -0.313, 0.051, 0.311, 0.099, 0.446),
      addBox(leg, colors.trim, 0, -0.187, 0.145, 0.129, 0.029, 0.018));
  }
  (addBox(torso, 2437693, 0, 0.066, -0.39, 0.36, 0.339, 0.14),
    addBox(torso, colors.hat, 0, 0.077, -0.442, 0.331, 0.284, 0.095),
    addBox(torso, colors.trim, 0, 0.075, -0.498, 0.293, 0.049, 0.018));
  const lensRim = addCylinder(
    torso,
    COLOR_NAVY,
    0.246,
    0.205,
    0.404,
    0.127,
    0.073,
    0.127,
  );
  lensRim.rotation.x = PI / 2;
  const lens = addCylinder(
    torso,
    16770722,
    0.246,
    0.205,
    0.449,
    0.101,
    0.023,
    0.101,
    true,
  );
  lens.rotation.x = PI / 2;
  const scale = [1, 0.935, 1.03][style];
  function animate(pose, time, torchOn = false, seated = false, emotion = 0) {
    const phase = pose.step,
      walk = min(1, pose.pace / 3),
      run = min(1, pose.pace / 6.4),
      jump = min(1, pose.jump * 2.5),
      breath = sin(time * 3.1 + style * 2.39),
      swing = sin(phase),
      wave = pose.wave > 0 ? min(1, pose.wave * 5, (1.65 - pose.wave) * 6) : 0,
      bob = (0.052 + 0.035 * run) * walk * absSin(phase) + 0.014 * breath,
      squash =
        1 -
        0.134 * pose.land +
        0.04 * jump +
        0.025 * walk * sin(2 * phase) +
        0.009 * breath;
    (body.scale.set(2 - squash, squash, 2 - squash),
      (torso.position.y = 0.585 + bob),
      torso.rotation.set(
        0.15 * run - 0.15 * jump,
        0.083 * walk * swing,
        -0.105 * walk * swing + 0.02 * breath,
      ),
      head.rotation.set(
        0.065 * sin(time * 3.3 + style) + 0.069 * walk * cos(2 * phase),
        0.125 * cos(time * 1.64 + style * 2.93) * (1 - walk),
        0.051 * swing * walk + 0.055 * wave,
      ));
    const blinkPhase = (time + style * 0.86) % 3.8,
      blink = blinkPhase < 0.14 ? Math.abs(blinkPhase - 0.07) / 0.07 : 1;
    (eyes.forEach((eye) =>
      eye.scale.set(
        1 + emotion * 0.12,
        max(0.054, blink) * (1 + emotion * 0.29),
        1,
      ),
    ),
      brows.forEach(
        (brow, i) =>
          (brow.position.y =
            0.187 + emotion * 0.049 + wave * (i ? 0.005 : 0.038)),
      ),
      (mouth.scale.y = 0.109 * (1 + 0.62 * wave + emotion * 0.97)),
      (lens.material = getMaterial(torchOn ? 16777171 : 9150883, torchOn)),
      legs.forEach((leg, i) => {
        const side = i ? 1 : -1;
        ((leg.rotation.x = seated
          ? -1.25
          : side * (swing * (0.61 + 0.22 * run) * walk + 0.59 * jump)),
          (leg.position.y = 0.36 + max(0, side * cos(phase)) * 0.108 * walk));
        const arm = arms[i];
        ((arm.rotation.x = seated
          ? -1.25
          : -side * swing * walk * 0.82 - 0.135),
          (arm.rotation.z = side * (0.2 + 0.122 * run + 0.69 * jump)),
          i &&
            wave &&
            !seated &&
            ((arm.rotation.x = -0.21),
            (arm.rotation.z += wave * (2.03 + 0.34 * sin(time * 17)))));
      }),
      root.scale.setScalar(scale * (seated ? 0.625 : 1)));
  }
  return { root: root, animate: animate, lens: lens };
}

const absSin = (angle) => Math.abs(Math.sin(angle));

function createPeople(scene, terrain, vanBody) {
  const characters = [0, 1, 2].map((style) => createCharacter(scene, style)),
    torch = addGroup(scene),
    torchLight = addSpotlight(torch, 0, 0, 0, 16769448, 0.341, 26, 430, 0.103);
  torchLight.lamp.rotation.x = -0.165;
  const shadowMaterial = new MeshBasicMaterial({
      color: 1053478,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    }),
    shadow = new Mesh(new CircleGeometry(0.5, 18), shadowMaterial);
  scene.add(shadow);
  const idlePose = { step: 0, pace: 0, jump: 0, land: 0, wave: 0 },
    up = new Vector3(0, 0, 1),
    normal = new Vector3(),
    fill = new PointLight(16767653, 9, 5.8, 1.5);
  return (
    scene.add(fill),
    (trip, time, driverId, cargoView, inCabin) => {
      const walking = trip?.walking,
        driving = trip && !walking,
        character = characters[driverId],
        root = character.root,
        visible = trip ? !inCabin : !cargoView;
      for (const other of characters)
        other.root.visible = other === character && visible;
      if (
        ((torch.visible = !!(walking && trip.walk.torch)),
        (shadow.visible = visible && !driving),
        (fill.visible = shadow.visible),
        !visible)
      )
        return;
      if (driving) {
        (root.position
          .set(-0.49, 0.166, -1.083)
          .applyQuaternion(vanBody.quaternion)
          .add(vanBody.position),
          root.quaternion.copy(vanBody.quaternion),
          root.rotateY(Math.PI),
          character.animate(
            idlePose,
            time,
            false,
            true,
            trip.honk > 0 || trip.threat.mode === "pursuit" ? 1 : 0,
          ));
        return;
      }
      if (walking) {
        const hero = trip.walk.hero;
        (root.position.set(hero.x, hero.y, hero.z),
          root.rotation.set(0, hero.yaw, 0),
          character.animate(
            hero,
            time,
            trip.walk.torch,
            false,
            hero.jump > 0 || trip.threat.mode === "pursuit" ? 1 : 0,
          ),
          torch.visible &&
            (character.lens.getWorldPosition(torch.position),
            setModelYaw(torch, hero.yaw)),
          (fill.intensity = 6),
          fill.position.set(
            hero.x + Math.sin(trip.walk.camera) * 1.8,
            hero.y + 2.47,
            hero.z + Math.cos(trip.walk.camera) * 1.8,
          ));
      } else {
        const x = vanBody.position.x + 3.81,
          z = vanBody.position.z - 0.96;
        (root.position.set(x, terrain.height(x, z), z),
          root.rotation.set(0, 2.64 + 0.09 * Math.sin(time * 1.17), 0),
          character.animate(
            { ...idlePose, wave: Math.max(0, 1.65 - (time % 5.8)) },
            time,
          ),
          (fill.intensity = 26),
          fill.position
            .copy(vanBody.position)
            .add(new Vector3(5.1, 1.2, -2.95)));
      }
      const pos = root.position,
        groundY = terrain.height(pos.x, pos.z),
        slopeX =
          terrain.height(pos.x + 0.31, pos.z) -
          terrain.height(pos.x - 0.31, pos.z),
        slopeZ =
          terrain.height(pos.x, pos.z + 0.31) -
          terrain.height(pos.x, pos.z - 0.31);
      (normal.set(-slopeX, 0.62, -slopeZ).normalize(),
        shadow.quaternion.setFromUnitVectors(up, normal),
        shadow.position.set(pos.x, groundY + 0.036, pos.z),
        shadow.scale.setScalar(Math.max(0.46, 1 - (pos.y - groundY) * 0.28)));
    }
  );
}

function updateWalkView(camera, trip) {
  const walk = trip.walk,
    hero = walk.hero,
    van = trip.van,
    terrain = walk.terrain,
    camSin = Math.sin(walk.camera),
    camCos = Math.cos(walk.camera),
    vanSin = Math.sin(van.yaw),
    vanCos = Math.cos(van.yaw),
    torchOffset = walk.torch ? Math.min(0.27, 1.07 / walk.distance) : 0,
    dirX = camSin - camCos * torchOffset,
    dirZ = camCos + camSin * torchOffset,
    pitch = walk.pitch + (walk.torch ? 0.083 : 0),
    eyeY = hero.y - hero.jump * 0.43 + 1.01;
  let dist = walk.distance,
    lift = Math.tan(pitch) * dist;
  for (let i = 1; i <= 36; i++) {
    const d = (walk.distance * i) / 36,
      px = hero.x + dirX * d,
      pz = hero.z + dirZ * d;
    if (
      walk.solids.some(
        (solid) =>
          Math.abs(solid.x - px) < solid.w / 2 + 0.21 &&
          Math.abs(solid.z - pz) < solid.l / 2 + 0.21,
      ) ||
      walk.trunks.some(
        (tree) =>
          Math.abs(tree.x - px) < 1.55 &&
          Math.hypot(tree.x - px, tree.z - pz) < tree.r + 0.46,
      )
    ) {
      ((dist = Math.max(0.78, d - 0.26)), (lift = Math.tan(pitch) * dist));
      break;
    }
  }
  const maxDist = dist;
  for (let i = 1; i <= 28; i++) {
    const k = i / 28,
      px = hero.x + dirX * k * maxDist,
      pz = hero.z + dirZ * k * maxDist,
      dx = px - van.position.x,
      dz = pz - van.position.z,
      lx = dx * vanCos - dz * vanSin,
      lz = dx * vanSin + dz * vanCos;
    let floorY = terrain.height(px, pz) + 0.39;
    if (
      (Math.abs(lx) < 1.16 &&
        Math.abs(lz) < 2.57 &&
        (floorY = Math.max(
          floorY,
          van.position.y + (lz < -0.49 ? 1.84 : 1.14),
        )),
      floorY - eyeY > k * 4.9)
    ) {
      ((dist = Math.max(0.58, k * maxDist - 0.35)),
        (lift = Math.max(1.84, Math.min(3.3, (lift * dist) / maxDist))));
      break;
    }
    lift = Math.max(lift, (floorY - eyeY) / k);
  }
  (dist < 1.8 && (lift = Math.max(lift, 1.84)),
    camera.position.set(
      hero.x + dirX * dist,
      Math.max(
        eyeY + lift,
        terrain.height(hero.x + dirX * dist, hero.z + dirZ * dist) + 0.48,
      ),
      hero.z + dirZ * dist,
    ),
    (camera.fov = 53),
    camera.lookAt(
      hero.x - camCos * torchOffset * dist,
      eyeY,
      hero.z + camSin * torchOffset * dist,
    ));
}

function resolveCameraCollision(terrain, target, desired) {
  const from = target,
    pos = desired.clone(),
    dx = pos.x - from.x,
    dz = pos.z - from.z,
    lenSq = Math.max(0.01, dx * dx + dz * dz);
  let fraction = 1;
  function test(obj, halfW, halfL) {
    if (
      Math.abs(obj.x - from.x) > halfW + 12 ||
      Math.abs(obj.z - from.z) > halfL + 12
    )
      return;
    const proj = clamp(
      ((obj.x - from.x) * dx + (obj.z - from.z) * dz) / lenSq,
      0,
      1,
    );
    proj < 0.15 ||
      obj.y + obj.h < from.y ||
      (Math.abs(from.x + dx * proj - obj.x) < halfW + 0.37 &&
        Math.abs(from.z + dz * proj - obj.z) < halfL + 0.37 &&
        (fraction = Math.min(
          fraction,
          Math.max(
            0.14,
            proj - (Math.max(halfW, halfL) + 0.45) / Math.sqrt(lenSq),
          ),
        )));
  }
  for (const block of terrain.blocks) test(block, block.w / 2, block.l / 2);
  for (const tree of terrain.trees) test(tree, tree.r, tree.r);
  (pos.lerp(from, 1 - fraction), fraction < 0.48 && (pos.y += 2.5));
  for (let i = 1; i <= 22; i++) {
    const k = i / 22,
      x = from.x + (pos.x - from.x) * k,
      z = from.z + (pos.z - from.z) * k;
    pos.y = Math.max(
      pos.y,
      from.y + (terrain.height(x, z) + 0.48 - from.y) / k,
    );
  }
  return pos;
}

export { createPeople, resolveCameraCollision, updateWalkView };
