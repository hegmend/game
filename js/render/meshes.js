/*
 * Будівельні блоки 3D-моделей: групи, примітиви (box / cylinder / sphere), кеш матеріалів,
 * текстури з canvas, сяйво-спрайти, таблички з текстом, прожектори та пакетний InstancedMesh.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Matrix3,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from "three";

const addGroup = (parent, x = 0, y = 0, z = 0) => {
  const group = new Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
};

const GEOMETRIES = {
  box: new BoxGeometry(),
  round: new CylinderGeometry(0.5, 0.5, 1, 12),
  pine: new ConeGeometry(0.5, 1, 7),
  rock: new DodecahedronGeometry(0.5),
  cap: new SphereGeometry(0.5, 12, 8),
  roof: new CylinderGeometry(0.08, 0.5, 1, 8),
};

const materialCache = new Map();

function getMaterial(color, unlit = false) {
  if (color != null && color.isMaterial) {
    return color;
  }
  const key = color + "_" + unlit;
  if (!materialCache.has(key)) {
    materialCache.set(
      key,
      unlit
        ? new MeshBasicMaterial({ color: color })
        : new MeshLambertMaterial({ color: color, flatShading: true }),
    );
  }
  return materialCache.get(key);
}

function addMesh(parent, shape, color, x, y, z, sx, sy, sz, unlit = false) {
  const mesh = new Mesh(GEOMETRIES[shape], getMaterial(color, unlit));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

/*
 * Об'єднання статичних деталей. Моделі зібрані з десятків коробок і циліндрів,
 * і кожна деталь — окремий виклик малювання. mergeStaticMeshes() зливає деталі
 * однієї групи з однаковим матеріалом в одну геометрію: вигляд той самий,
 * а викликів малювання в рази менше. Підгрупи (колеса, руки, шлагбаум) обробляються
 * окремо, тож їхня анімація як цілого працює далі.
 */
const dynamicMeshes = new WeakSet();

/** Позначити деталь, яку код змінює окремо (видимість, матеріал, масштаб) — її не зливати. */
function markDynamic(mesh) {
  dynamicMeshes.add(mesh);
  return mesh;
}

const canMerge = (object) =>
  object.isMesh &&
  !object.isInstancedMesh &&
  !object.isSkinnedMesh &&
  !dynamicMeshes.has(object) &&
  object.visible &&
  object.children.length === 0 &&
  object.renderOrder === 0 &&
  !Array.isArray(object.material) &&
  !object.material.transparent &&
  object.geometry.attributes.position &&
  !object.geometry.morphAttributes.position;

/** Склеїти геометрії деталей (уже в системі координат батьківської групи). */
function mergeGeometries(meshes) {
  const names = Object.keys(meshes[0].geometry.attributes);
  let vertexCount = 0;
  let indexCount = 0;
  for (const mesh of meshes) {
    const { geometry } = mesh;
    vertexCount += geometry.attributes.position.count;
    indexCount += geometry.index
      ? geometry.index.count
      : geometry.attributes.position.count;
  }
  const arrays = {};
  for (const name of names) {
    arrays[name] = new Float32Array(
      vertexCount * meshes[0].geometry.attributes[name].itemSize,
    );
  }
  const index = new (vertexCount > 65535 ? Uint32Array : Uint16Array)(
    indexCount,
  );
  const normalMatrix = new Matrix3();
  const vector = new Vector3();
  let vertexOffset = 0;
  let indexOffset = 0;
  for (const mesh of meshes) {
    const { geometry } = mesh;
    mesh.updateMatrix();
    normalMatrix.getNormalMatrix(mesh.matrix);
    const count = geometry.attributes.position.count;
    for (const name of names) {
      const source = geometry.attributes[name];
      const target = arrays[name];
      const size = source.itemSize;
      for (let i = 0; i < count; i++) {
        const at = (vertexOffset + i) * size;
        if (name === "position" || name === "normal") {
          vector.fromBufferAttribute(source, i);
          if (name === "position") vector.applyMatrix4(mesh.matrix);
          else vector.applyMatrix3(normalMatrix).normalize();
          target[at] = vector.x;
          target[at + 1] = vector.y;
          target[at + 2] = vector.z;
        } else {
          for (let k = 0; k < size; k++)
            target[at + k] = source.getComponent(i, k);
        }
      }
    }
    // Від'ємний масштаб дзеркалить деталь: розвертаємо трикутники, щоб не зникли грані.
    const mirrored = mesh.matrix.determinant() < 0;
    const sourceIndex = geometry.index?.array;
    const triangles = (sourceIndex ? sourceIndex.length : count) / 3;
    for (let t = 0; t < triangles; t++) {
      const a = sourceIndex ? sourceIndex[t * 3] : t * 3;
      const b = sourceIndex ? sourceIndex[t * 3 + 1] : t * 3 + 1;
      const c = sourceIndex ? sourceIndex[t * 3 + 2] : t * 3 + 2;
      index[indexOffset++] = a + vertexOffset;
      index[indexOffset++] = (mirrored ? c : b) + vertexOffset;
      index[indexOffset++] = (mirrored ? b : c) + vertexOffset;
    }
    vertexOffset += count;
  }
  const merged = new BufferGeometry();
  for (const name of names) {
    merged.setAttribute(
      name,
      new BufferAttribute(
        arrays[name],
        meshes[0].geometry.attributes[name].itemSize,
      ),
    );
  }
  merged.setIndex(new BufferAttribute(index, 1));
  merged.computeBoundingSphere();
  return merged;
}

/** Злити статичні деталі в `root` і в усіх його підгрупах. Повертає кількість прибраних мешів. */
function mergeStaticMeshes(root) {
  let removed = 0;
  root.traverse((node) => {
    if (node.isMesh) return;
    const byMaterial = new Map();
    for (const child of node.children) {
      if (!canMerge(child)) continue;
      const key =
        child.material.uuid +
        "|" +
        Object.keys(child.geometry.attributes).sort().join();
      if (!byMaterial.has(key)) byMaterial.set(key, []);
      byMaterial.get(key).push(child);
    }
    for (const meshes of byMaterial.values()) {
      if (meshes.length < 2) continue;
      const merged = new Mesh(mergeGeometries(meshes), meshes[0].material);
      merged.userData.merged = true;
      node.remove(...meshes);
      node.add(merged);
      removed += meshes.length - 1;
    }
  });
  return removed;
}

/** Звільнити геометрії, створені mergeStaticMeshes (перед повторною збіркою моделі). */
function disposeMerged(root) {
  root.traverse((node) => {
    if (node.userData.merged) node.geometry.dispose();
  });
}

const addBox = (parent, ...args) => addMesh(parent, "box", ...args);
const addCylinder = (parent, ...args) => addMesh(parent, "round", ...args);
const addSphere = (parent, ...args) => addMesh(parent, "cap", ...args);

function makeCanvasTexture(width, height, draw) {
  let canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 16; // three.js обріже до максимуму відеокарти
  return texture;
}

const GLOW_TEXTURE = makeCanvasTexture(96, 96, (ctx) => {
  let gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (let [stop, alpha] of [
    [0, 1],
    [0.11, 0.68],
    [0.34, 0.27],
    [0.64, 0.066],
    [1, 0],
  ]) {
    gradient.addColorStop(stop, "rgba(255,255,255," + alpha + ")");
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 96, 96);
});

function addGlow(parent, x, y, z, size, color, opacity = 0.7) {
  const sprite = new Sprite(
    new SpriteMaterial({
      color: color,
      map: GLOW_TEXTURE,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      opacity: opacity,
    }),
  );
  sprite.position.set(x, y, z);
  sprite.scale.setScalar(size);
  parent.add(sprite);
  return sprite;
}

function addSign(
  parent,
  x,
  y,
  z,
  width,
  height,
  text,
  rotY = 0,
  background = "#153c4c",
  foreground = "#f1ffd1",
) {
  const texWidth = Math.round((128 * width) / height);
  const texture = makeCanvasTexture(texWidth, 128, (ctx, w, h) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = foreground;
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.font = "900 75px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = foreground;
    ctx.fillText(text, w / 2, 67, w - 40);
  });
  const mesh = new Mesh(
    new PlaneGeometry(width, height),
    new MeshBasicMaterial({ map: texture }),
  );
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
  return mesh;
}

function addSpotlight(
  parent,
  x,
  y,
  z,
  color,
  angle,
  distance,
  intensity,
  alpha = 0.068,
) {
  const lamp = addGroup(parent, x, y, z);
  const light = new SpotLight(color, intensity, distance, angle, 0.58, 1.58);
  light.target.position.set(0, 0, -distance);
  lamp.add(light, light.target);
  const beamMaterial = new ShaderMaterial({
    uniforms: {
      tint: {
        value: new Color(color),
      },
      alpha: { value: alpha },
    },
    vertexShader:
      "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec2 v; uniform vec3 tint; uniform float alpha; void main(){gl_FragColor=vec4(tint,alpha*pow(v.y,1.8));}",
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const beam = new Mesh(new ConeGeometry(1, 1, 24, 1, true), beamMaterial);
  beam.rotation.x = Math.PI / 2;
  lamp.add(beam);
  function tune(dist, ang, power, opacity = alpha) {
    light.angle = ang;
    light.distance = dist;
    light.intensity = power;
    const length = dist * 0.65;
    const radius = length * Math.tan(ang);
    beam.position.z = -length * 0.5;
    beam.scale.set(radius, length, radius);
    beam.visible = power > 0;
    beamMaterial.uniforms.alpha.value = opacity;
  }
  tune(distance, angle, intensity);
  return { lamp: lamp, light: light, tune: tune };
}

function createInstanceBatcher(parent) {
  const groups = new Map();
  const dummy = new Object3D();
  const tint = new Color();
  const basicMaterial = new MeshBasicMaterial();
  const lambertMaterial = new MeshLambertMaterial({ flatShading: true });
  return {
    put(type, color, x, y, z, sx, sy, sz, rotY = 0, bright = false, rotZ = 0) {
      let key = [type, Math.floor(x / 85), Math.floor(z / 85), bright].join(
        ".",
      );
      if (!groups.has(key)) {
        groups.set(key, { type: type, bright: bright, entries: [] });
      }
      groups.get(key).entries.push([color, x, y, z, sx, sy, sz, rotY, rotZ]);
    },
    flush() {
      for (let {
        type: type,
        bright: bright,
        entries: entries,
      } of groups.values()) {
        let mesh = new InstancedMesh(
          GEOMETRIES[type],
          bright ? basicMaterial : lambertMaterial,
          entries.length,
        );
        entries.forEach(([color, x, y, z, sx, sy, sz, rotY, rotZ], i) => {
          dummy.position.set(x, y, z);
          dummy.scale.set(sx, sy, sz);
          dummy.rotation.set(0, rotY, rotZ);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          mesh.setColorAt(i, tint.set(color));
        });
        mesh.computeBoundingSphere();
        mesh.userData.cluster = true;
        parent.add(mesh);
      }
      groups.clear();
    },
  };
}

export {
  addBox,
  addCylinder,
  addGlow,
  addGroup,
  addSign,
  addSphere,
  addSpotlight,
  createInstanceBatcher,
  disposeMerged,
  getMaterial,
  markDynamic,
  mergeStaticMeshes,
};
