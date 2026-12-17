/*
 * Сцена світу: небо, туман, світло, меш рельєфу, дерева, будівлі, об'єкти вздовж доріг, КПП.
 */
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PointLight,
  RingGeometry,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Vector3,
} from "three";
import { seededRandom } from "../game/utils.js";
import {
  CHECKPOINT,
  DEPOTS,
  pointOnRoad,
  ROADS,
  SURFACES,
  UNLOAD_POINT,
} from "../game/map.js";
import {
  addBox,
  addCylinder,
  addGlow,
  addGroup,
  addSign,
  createInstanceBatcher,
  mergeStaticMeshes,
} from "./meshes.js";
import { Gate } from "../game/checkpoint.js";

const PI = Math.PI;

function createSky(scene) {
  scene.fog = new FogExp2(6445188, 0.0114);
  const sky = new Mesh(
    new SphereGeometry(355, 40, 24),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader:
        "varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 p;
    float rand(vec2 co){return fract(sin(dot(co,vec2(44.1,73.1)))*32987.5);}
    void main(){
      vec3 d=normalize(p);float h=max(0.,d.y);
      vec3 c=mix(vec3(.66,.39,.54),vec3(.178,.191,.39),smoothstep(.0,.235,h));
      c=mix(c,vec3(.026,.047,.145),smoothstep(.14,.65,h));
      vec2 a=vec2(atan(d.x,d.z),asin(d.y))*112.;
      float v=rand(floor(a)),s=length(fract(a)-.5);
      c+=smoothstep(.956,.999,v)*(1.-smoothstep(.012,.158,s))*smoothstep(.05,.32,h);
      float m=distance(d,normalize(vec3(.34,.214,-1.)));
      c+=vec3(.63,.58,.55)*(.75*exp(-m*17.)+.35*exp(-m*6.));
      c=mix(c,vec3(1.,.954,.796),1.-smoothstep(.042,.044,m));
      gl_FragColor=vec4(c,1.);
    }`,
    }),
  );
  sky.renderOrder = -20;
  scene.add(sky);
  scene.add(new HemisphereLight(11255807, 8415637, 1.28));
  const moonLight = new DirectionalLight(13750271, 1.5);
  moonLight.position.set(-45, 68, -55);
  scene.add(moonLight);
  const fillLight = new DirectionalLight(9609215, 0.51);
  fillLight.position.set(10, 12, 31);
  scene.add(fillLight);
  return sky;
}

function createTerrainMesh(scene, terrain) {
  const positions = new BufferAttribute(terrain.xyz, 3);
  const roadData = new BufferAttribute(terrain.meta, 4);
  const colors = new BufferAttribute(
    new Float32Array(terrain.kinds.length * 3),
    3,
  );
  const color = new Color();
  const rand = seededRandom(745);
  for (let i = 0; i < terrain.kinds.length; i++) {
    const kind = terrain.kinds[i];
    color.set(SURFACES[kind].color);
    color.multiplyScalar(
      kind === "asphalt" ? 0.93 + 0.12 * rand() : 0.78 + 0.44 * rand(),
    );
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  const material = new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `attribute vec4 road; varying vec4 stripe; varying vec3 xyz;
` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
stripe=road;xyz=position;`,
      );
    shader.fragmentShader =
      `varying vec4 stripe;varying vec3 xyz;
` +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      float lane=abs(stripe.x); float s=stripe.y;
      // Згладжування: наскільки змінюються величини на один піксель екрана.
      float aa=fwidth(lane); float sa=max(fwidth(s),1e-4);
      vec2 cell=xyz.xz*16.;
      float cellPx=max(fwidth(cell.x),fwidth(cell.y));
      // Дрібний «знос» (комірки 6 см) удалині плавно переходить у середнє значення,
      // інакше він мерехтить і виглядає як піксельний шум.
      float wear=mix(fract(41.9*sin(dot(floor(cell),vec2(43.,107.)))),.5,smoothstep(.3,1.,cellPx));
      float side=1.-smoothstep(.041-aa,.107+aa,abs(lane-4.74));
      float mid=(1.-smoothstep(.054-aa,.122+aa,lane))*smoothstep(4.3-sa,4.3+sa,mod(s,8.));
      float line=max(mid,side)*step(lane,5.1)*step(stripe.w,5.25);
      if(abs(xyz.z-72.)<11.||abs(xyz.z-121.)<6.||xyz.z>260.||xyz.z< -294.)line=0.;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.87,.65),line*(.55+.38*wear));
      if(stripe.w<2.1&&stripe.z>.12)diffuseColor.rgb*=.7+.4*wear;
      diffuseColor.rgb+=vec3(.055,.086,.14)*smoothstep(.64,.96,stripe.z)*(.44+.33*sin(xyz.z*5.+xyz.x));
    `,
      );
  };
  for (let cx = 0; cx < terrain.nx - 1; cx += 40) {
    for (let cz = 0; cz < terrain.nz - 1; cz += 40) {
      const indices = [];
      const geometry = new BufferGeometry();
      for (let ix = cx; ix < Math.min(cx + 40, terrain.nx - 1); ix++) {
        let offset = 6 * (ix * (terrain.nz - 1) + cz);
        indices.push(
          ...terrain.indices.subarray(
            offset,
            offset + 6 * Math.min(40, terrain.nz - 1 - cz),
          ),
        );
      }
      geometry.setAttribute("position", positions);
      geometry.setAttribute("color", colors);
      geometry.setAttribute("road", roadData);
      geometry.setIndex(indices);
      geometry.boundingSphere = new Sphere(
        new Vector3(
          terrain.xyz[indices[0] * 3] + 25,
          0,
          terrain.xyz[indices[0] * 3 + 2] - 25,
        ),
        44,
      );
      const mesh = new Mesh(geometry, material);
      mesh.userData.cluster = true;
      scene.add(mesh);
    }
  }
}

function createTrees(scene, terrain, batch) {
  const rand = seededRandom(1243);
  for (const { x: x, y: y, z: z, h: height, r: radius } of terrain.trees) {
    const shade = rand();
    const yaw = rand() * PI;
    batch.put(
      "round",
      3549243,
      x,
      y + height * 0.19 - 0.3,
      z,
      radius * 2,
      height * 0.43 + 0.95,
      radius * 2,
    );
    for (let tier = 0; tier < 3; tier++) {
      let size = (0.52 - tier * 0.092) * height;
      batch.put(
        "pine",
        [
          [1125177, 1587526, 2380116],
          [1517891, 1980758, 2445669],
          [1517371, 2110025, 2442844],
        ][Math.floor(shade * 3)][tier],
        x,
        y + height * (0.411 + tier * 0.182),
        z,
        size,
        height * 0.505,
        size,
        yaw + tier * 1.48,
      );
    }
  }
  for (const { x: x, y: y, z: z, size: size } of terrain.bushes) {
    batch.put(
      "rock",
      rand() < 0.5 ? 3565925 : 4352337,
      x,
      y + size * 0.24,
      z,
      size * 1.5,
      size * 0.94,
      size * 1.2,
      rand() * PI,
    );
    batch.put(
      "rock",
      2641228,
      x + 0.43,
      y + size * 0.49,
      z + 0.19,
      size,
      0.91 * size,
      size * 0.93,
      rand() * PI,
    );
  }
  for (const road of ROADS) {
    for (let distance = 4; distance < road.length; distance += 1.26) {
      const point = pointOnRoad(road, distance);
      const offset = (rand() < 0.5 ? -1 : 1) * (road.width + 1.8 + 3 * rand());
      const x = point.x + offset * Math.cos(point.yaw);
      const z = point.z - offset * Math.sin(point.yaw);
      const y = terrain.height(x, z);
      if (
        z < -208 ||
        DEPOTS.some((depot) => Math.hypot(x - depot.x, z - depot.z) < 16)
      ) {
        continue;
      }
      const size = rand() * 0.61 + 0.1;
      batch.put(
        "rock",
        rand() > 0.55 ? 5596539 : 4546640,
        x,
        y + size * 0.13,
        z,
        size * 1.45,
        size,
        size * 1.6,
        distance,
      );
      for (let i = 0; i < 4; i++) {
        batch.put(
          "pine",
          6717524,
          x + 0.7 + i * 0.087,
          y + 0.17,
          z + 0.13,
          0.127,
          0.39 + rand() * 0.41,
          0.13,
          distance,
          false,
          (rand() - 0.5) * 0.94,
        );
      }
    }
  }
}

function createBuildings(parent, terrain, batch) {
  const groups = [];
  for (const block of terrain.blocks) {
    const group = addGroup(parent, block.x, block.y, block.z);
    groups.push(group);
    if (block.type === "fence") {
      for (let x = -8.75; x < 9; x += 0.56) {
        addBox(group, 4477033, x, 1.05, 0, 0.485, 2.1, 0.113);
      }
      for (let y of [0.41, 1.75]) {
        addBox(group, 2503756, 0, y, 0.011, block.w, 0.15, 0.2);
      }
      continue;
    }
    if (block.type === "post") {
      addBox(group, 5661302, 0, 2.46, 0, 0.54, 5.3, 0.56);
      continue;
    }
    const isOffice = block.type === "office";
    const width = block.w;
    const height = block.h;
    const length = block.l;
    addBox(
      group,
      isOffice ? 9071957 : 5202292,
      0,
      height / 2 - 0.24,
      0,
      width,
      height + 0.5,
      length,
    );
    addBox(group, 2437447, 0, height, 0, width + 0.62, 0.36, length + 0.65);
    for (let side of [-1, 1]) {
      for (let z = -length / 2 + 1.4; z < length / 2; z += 3) {
        addBox(
          group,
          2108484,
          side * (width / 2 + 0.016),
          height * 0.63,
          z,
          0.12,
          1.48,
          1.93,
        );
        for (let pane of [-1, 1]) {
          addBox(
            group,
            isOffice ? 16761714 : 16429668,
            side * (width / 2 + 0.086),
            height * 0.63,
            z + pane * 0.44,
            0.05,
            1.21,
            0.792,
            true,
          );
        }
      }
      addBox(
        group,
        2569030,
        side * (width * 0.5 + 0.031),
        0.42,
        0,
        0.18,
        0.84,
        length,
      );
    }
    if (isOffice) {
      addBox(
        group,
        2438478,
        0.02,
        1.83,
        length / 2 + 0.016,
        width * 0.79,
        1.49,
        0.166,
      );
      addBox(
        group,
        16763270,
        0.02,
        1.83,
        length / 2 + 0.118,
        width * 0.72,
        1.3,
        0.035,
        true,
      );
    } else {
      for (let i = 0; i < 11; i++) {
        addBox(
          group,
          3621465,
          0,
          0.21 + i * 0.36,
          length / 2 + 0.02,
          5.54,
          0.333,
          0.112,
        );
      }
      addSign(
        group,
        0,
        5.01,
        length / 2 + 0.086,
        7.51,
        1.13,
        block.d
          ? ["АВТОБАЗА  01", "ЛІСГОСП  02", "ТЕРМІНАЛ  03"][block.d.start]
          : "ПРИЙМАННЯ",
      );
      addSign(
        group,
        width / 2 + 0.121,
        height - 0.73,
        0,
        8.4,
        1.08,
        block.d
          ? ["АВТОБАЗА  01", "ЛІСГОСП  02", "ТЕРМІНАЛ  03"][block.d.start]
          : "РОЗВАНТАЖЕННЯ",
        PI / 2,
      );
    }
    for (let x = -width / 2 + 0.42; x < width / 2; x += 1.65) {
      batch.put(
        "box",
        3556446,
        block.x + x,
        block.y + height * 0.5,
        block.z + length / 2 + 0.046,
        0.131,
        height,
        0.137,
      );
    }
  }
  // Будівлі статичні: зливаємо їхні деталі, щоб малювати кожну за кілька викликів.
  for (const group of groups) mergeStaticMeshes(group);
  for (const depot of DEPOTS) {
    for (let i = 0; i < 8; i++) {
      const x = depot.x - 4.86 + (i % 2) * 1.18;
      const z = depot.z - 4 + Math.floor(i / 2) * 1.23;
      const y = terrain.height(x, z);
      batch.put("box", 10052680, x, y + 0.54, z, 1.1, 1.1, 1.13);
      for (let dx of [-0.39, 0.39]) {
        batch.put("box", 14920809, x + dx, y + 0.55, z, 0.11, 1.15, 1.15);
      }
    }
    for (let i = 0; i < 4; i++) {
      batch.put(
        "box",
        16760162,
        depot.x - 2.2 + i * 1.46,
        terrain.height(depot.x, depot.z) + 0.02,
        depot.z + 4,
        1,
        0.025,
        0.16,
        0,
        true,
      );
    }
  }
}

function createRoadside(scene, terrain, batch) {
  for (const road of ROADS) {
    for (let distance = 10; distance < road.length; distance += 12) {
      const point = pointOnRoad(road, distance);
      if (!(
        Math.hypot(point.x, point.z - 72) < 13 ||
        point.z < -222 ||
        DEPOTS.some(
          (depot) => Math.hypot(point.x - depot.x, point.z - depot.z) < 17,
        )
      )) {
        for (let side of [-1, 1]) {
          const x = point.x + side * (road.width + 0.65) * Math.cos(point.yaw);
          const z = point.z - side * (road.width + 0.65) * Math.sin(point.yaw);
          const y = terrain.height(x, z);
          batch.put(
            "box",
            10267572,
            x,
            y + 0.52,
            z,
            0.153,
            1.21,
            0.17,
            point.yaw,
          );
          batch.put(
            "box",
            side > 0 ? 16738130 : 16768390,
            x,
            y + 0.933,
            z,
            0.18,
            0.163,
            0.2,
            point.yaw,
            true,
          );
          if (side === -1 && distance % 48 === 10 && road.id !== "bypass") {
            batch.put(
              "round",
              4931654,
              x,
              y + 3.61,
              z,
              0.254,
              7.58,
              0.254,
              point.yaw,
            );
            batch.put("box", 5264488, x + 1.11, y + 7.21, z, 2.46, 0.13, 0.14);
            batch.put(
              "box",
              16761971,
              x + 2.22,
              y + 7.11,
              z,
              1.04,
              0.147,
              0.421,
              0,
              true,
            );
            addGlow(scene, x + 2.22, y + 7, z, 3.8, 16756049);
          }
        }
      }
    }
  }
  function addRoadSign(x, z, text, rotY, raise = 0) {
    const y = terrain.height(x, z);
    if (!raise) {
      addCylinder(scene, 6385280, x, y + 1.66, z, 0.105, 3.43, 0.105);
    }
    addSign(
      scene,
      x,
      y + 2.7 + raise,
      z,
      5.64,
      1.01,
      text,
      rotY,
      "#173648",
      "#f5e8a7",
    );
  }
  addRoadSign(-6, 74, "↖  ОБ’ЇЗНА", 0.18, 1.13);
  addRoadSign(-6, 74, "КПП  ↗", 0.18);
  addRoadSign(12, 131, "КПП  ↑", 0.35);
  addRoadSign(-13, 86, "РОЗВИЛКА  ↗", -0.65);
  addRoadSign(29.83, -190, "КПП  ·  40 м", -0.14);
  addRoadSign(-99, -41, "НИЗЬКА  ПЕРЕДАЧА", -0.44);
  addRoadSign(-48, -281, "ФІНІШ  →", -1.06);
  const checkpoint = addGroup(
    scene,
    CHECKPOINT[0],
    terrain.height(...CHECKPOINT),
    CHECKPOINT[1],
  );
  addBox(checkpoint, 2046279, 0, 5, 0, 11.3, 1.18, 0.56);
  addSign(checkpoint, 0, 5, 0.293, 10.93, 1.02, "КПП    •    СІРА ЗОНА");
  for (let side of [-1, 1]) {
    addBox(checkpoint, 14918987, 5.3 * side, 0.8, 0, 0.77, 1.6, 0.78);
    addBox(checkpoint, 16734006, 5.3 * side, 4.2, 0.31, 0.48, 0.25, 0.16, true);
    addGlow(checkpoint, 5.3 * side, 4.2, 0.41, 1.23, 16727081);
    for (let i = 0; i < 5; i++) {
      const x = side * (4.45 + i * 0.13);
      addBox(checkpoint, 15169581, x, 0.34, 3 + i * 1.94, 0.55, 0.71, 0.73);
      addBox(
        checkpoint,
        16768444,
        x,
        0.47,
        3 + i * 1.94,
        0.56,
        0.14,
        0.75,
        true,
      );
    }
  }
  const barrierArm = addGroup(checkpoint, -5.13, 1.02, 0);
  addBox(barrierArm, 16246728, 5.03, 0, 0, 10.1, 0.23, 0.19, true);
  for (let i = 0; i < 13; i++) {
    addBox(
      barrierArm,
      15942707,
      0.35 + i * 0.767,
      0,
      0,
      0.34,
      0.246,
      0.207,
      true,
    );
  }
  const unload = addGroup(
    scene,
    UNLOAD_POINT[0],
    terrain.height(...UNLOAD_POINT) + 0.04,
    UNLOAD_POINT[1],
  );
  const ring = new Mesh(
    new RingGeometry(9.43, 9.76, 64),
    new MeshBasicMaterial({ color: 5436093, side: DoubleSide }),
  );
  ring.rotation.x = -PI / 2;
  unload.add(ring);
  addSign(
    unload,
    0,
    3.4,
    -9,
    8.2,
    1.18,
    "РОЗВАНТАЖЕННЯ",
    0,
    "#155844",
    "#97ffdf",
  );
  for (let side of [-1, 1]) {
    addCylinder(unload, 4849618, side * 6.7, 2.2, -7, 0.13, 4.5, 0.13, true);
    addGlow(unload, side * 6.7, 4.4, -7, 3.3, 4915131);
  }
  const beacon = addCylinder(
    unload,
    new MeshBasicMaterial({
      color: 4453046,
      opacity: 0.18,
      transparent: true,
      depthWrite: false,
    }),
    0,
    20,
    0,
    2.1,
    40,
    2.1,
  );
  mergeStaticMeshes(checkpoint);
  mergeStaticMeshes(unload);
  return { arm: barrierArm, beacon: beacon };
}

function createEnvironment(scene, terrain) {
  const sky = createSky(scene);
  const batch = createInstanceBatcher(scene);
  createTerrainMesh(scene, terrain);
  createTrees(scene, terrain, batch);
  createBuildings(scene, terrain, batch);
  const { arm: barrierArm, beacon: beacon } = createRoadside(
    scene,
    terrain,
    batch,
  );
  batch.flush();
  const clusters = scene.children.filter((child) => child.userData.cluster);
  const depotLight = new PointLight(16753227, 115, 24, 1.5);
  scene.add(depotLight);
  return function (camera, trip, depot, time) {
    sky.position.copy(camera.position);
    const nearUnload = camera.position.z < -190;
    depotLight.position.set(
      nearUnload ? 26 : depot.x - 3,
      nearUnload ? 4.6 : terrain.height(depot.x, depot.z) + 6,
      nearUnload ? -235 : depot.z - 3,
    );
    const fogBoost = Math.exp(-(((camera.position.z + 60) / 65) ** 2));
    scene.fog.density = 0.0098 + 0.0078 * fogBoost;
    for (let cluster of clusters) {
      let sphere = cluster.boundingSphere || cluster.geometry.boundingSphere;
      cluster.visible =
        sphere.center.distanceTo(camera.position) < 175 + sphere.radius;
    }
    barrierArm.rotation.z =
      (trip?.open || 0) * (trip?.gate === Gate.BROKEN ? -1.25 : 1.47);
    barrierArm.visible = trip?.gate !== Gate.BROKEN || trip.open < 0.84;
    beacon.material.opacity = 0.15 + 0.03 * Math.sin(time * 3);
  };
}

export { createEnvironment };
