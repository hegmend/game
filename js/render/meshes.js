/*
 * Будівельні блоки 3D-моделей: групи, примітиви (box / cylinder / sphere), кеш матеріалів,
 * текстури з canvas, сяйво-спрайти, таблички з текстом, прожектори та пакетний InstancedMesh.
 */
import {
  AdditiveBlending,
  BoxGeometry,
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
} from "three";

const addGroup = (parent, x = 0, y = 0, z = 0) => {
    const group = new Group();
    return (group.position.set(x, y, z), parent.add(group), group);
  },
  GEOMETRIES = {
    box: new BoxGeometry(),
    round: new CylinderGeometry(0.5, 0.5, 1, 12),
    pine: new ConeGeometry(0.5, 1, 7),
    rock: new DodecahedronGeometry(0.5),
    cap: new SphereGeometry(0.5, 12, 8),
    roof: new CylinderGeometry(0.08, 0.5, 1, 8),
  },
  materialCache = new Map();

function getMaterial(color, unlit = false) {
  if (color != null && color.isMaterial) return color;
  const key = color + "_" + unlit;
  return (
    materialCache.has(key) ||
      materialCache.set(
        key,
        unlit
          ? new MeshBasicMaterial({ color: color })
          : new MeshLambertMaterial({ color: color, flatShading: true }),
      ),
    materialCache.get(key)
  );
}

function addMesh(parent, shape, color, x, y, z, sx, sy, sz, unlit = false) {
  const mesh = new Mesh(GEOMETRIES[shape], getMaterial(color, unlit));
  return (
    mesh.position.set(x, y, z),
    mesh.scale.set(sx, sy, sz),
    parent.add(mesh),
    mesh
  );
}

const addBox = (parent, ...args) => addMesh(parent, "box", ...args),
  addCylinder = (parent, ...args) => addMesh(parent, "round", ...args),
  addSphere = (parent, ...args) => addMesh(parent, "cap", ...args);

function makeCanvasTexture(width, height, draw) {
  let canvas = document.createElement("canvas");
  ((canvas.width = width),
    (canvas.height = height),
    draw(canvas.getContext("2d"), width, height));
  const texture = new CanvasTexture(canvas);
  return (
    (texture.colorSpace = SRGBColorSpace),
    (texture.anisotropy = 4),
    texture
  );
}

const GLOW_TEXTURE = makeCanvasTexture(96, 96, (ctx) => {
  let gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (let [stop, alpha] of [
    [0, 1],
    [0.11, 0.68],
    [0.34, 0.27],
    [0.64, 0.066],
    [1, 0],
  ])
    gradient.addColorStop(stop, "rgba(255,255,255," + alpha + ")");
  ((ctx.fillStyle = gradient), ctx.fillRect(0, 0, 96, 96));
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
  return (
    sprite.position.set(x, y, z),
    sprite.scale.setScalar(size),
    parent.add(sprite),
    sprite
  );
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
  const texWidth = Math.round((128 * width) / height),
    texture = makeCanvasTexture(texWidth, 128, (ctx, w, h) => {
      ((ctx.fillStyle = background),
        ctx.fillRect(0, 0, w, h),
        (ctx.strokeStyle = foreground),
        (ctx.lineWidth = 4),
        ctx.strokeRect(6, 6, w - 12, h - 12),
        (ctx.font = "900 75px Arial"),
        (ctx.textAlign = "center"),
        (ctx.textBaseline = "middle"),
        (ctx.fillStyle = foreground),
        ctx.fillText(text, w / 2, 67, w - 40));
    }),
    mesh = new Mesh(
      new PlaneGeometry(width, height),
      new MeshBasicMaterial({ map: texture }),
    );
  return (
    mesh.position.set(x, y, z),
    (mesh.rotation.y = rotY),
    parent.add(mesh),
    mesh
  );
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
  const lamp = addGroup(parent, x, y, z),
    light = new SpotLight(color, intensity, distance, angle, 0.58, 1.58);
  (light.target.position.set(0, 0, -distance), lamp.add(light, light.target));
  const beamMaterial = new ShaderMaterial({
      uniforms: { tint: { value: new Color(color) }, alpha: { value: alpha } },
      vertexShader:
        "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 v; uniform vec3 tint; uniform float alpha; void main(){gl_FragColor=vec4(tint,alpha*pow(v.y,1.8));}",
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    }),
    beam = new Mesh(new ConeGeometry(1, 1, 24, 1, true), beamMaterial);
  ((beam.rotation.x = Math.PI / 2), lamp.add(beam));
  function tune(dist, ang, power, opacity = alpha) {
    ((light.angle = ang), (light.distance = dist), (light.intensity = power));
    const length = dist * 0.65,
      radius = length * Math.tan(ang);
    ((beam.position.z = -length * 0.5),
      beam.scale.set(radius, length, radius),
      (beam.visible = power > 0),
      (beamMaterial.uniforms.alpha.value = opacity));
  }
  return (
    tune(distance, angle, intensity),
    { lamp: lamp, light: light, tune: tune }
  );
}

function createInstanceBatcher(parent) {
  const groups = new Map(),
    dummy = new Object3D(),
    tint = new Color(),
    basicMaterial = new MeshBasicMaterial(),
    lambertMaterial = new MeshLambertMaterial({ flatShading: true });
  return {
    put(type, color, x, y, z, sx, sy, sz, rotY = 0, bright = false, rotZ = 0) {
      let key = [type, Math.floor(x / 85), Math.floor(z / 85), bright].join(
        ".",
      );
      (groups.has(key) ||
        groups.set(key, { type: type, bright: bright, entries: [] }),
        groups.get(key).entries.push([color, x, y, z, sx, sy, sz, rotY, rotZ]));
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
        (entries.forEach(([color, x, y, z, sx, sy, sz, rotY, rotZ], i) => {
          (dummy.position.set(x, y, z),
            dummy.scale.set(sx, sy, sz),
            dummy.rotation.set(0, rotY, rotZ),
            dummy.updateMatrix(),
            mesh.setMatrixAt(i, dummy.matrix),
            mesh.setColorAt(i, tint.set(color)));
        }),
          mesh.computeBoundingSphere(),
          (mesh.userData.cluster = true),
          parent.add(mesh));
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
  getMaterial,
};
