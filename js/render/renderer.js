/*
 * GameRenderer: WebGLRenderer, камери, синхронізація 3D-сцени зі станом гри кожного кадру.
 */
import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { clamp } from "../game/utils.js";
import {
  createPeople,
  resolveCameraCollision,
  updateWalkView,
} from "./characters.js";
import { createEnvironment } from "./scene.js";
import { createPoliceCar, createSpray, createVan } from "./vehicles.js";

class GameRenderer {
  constructor(canvas, terrain) {
    ((this.terrain = terrain),
      (this.renderer = new WebGLRenderer({
        canvas: canvas,
        antialias: true,
        powerPreference: "high-performance",
      })),
      this.renderer.setPixelRatio(Math.min(1.45, devicePixelRatio)),
      (this.scene = new Scene()),
      (this.camera = new PerspectiveCamera(57, 1, 0.045, 440)),
      (this.timer = 0),
      (this.cargoView = false),
      (this.cabin = false),
      (this.snap = true),
      (this.environment = createEnvironment(this.scene, terrain)),
      (this.van = createVan(this.scene)),
      (this.people = createPeople(this.scene, terrain, this.van.body)),
      (this.police = createPoliceCar(this.scene)),
      (this.guard = createPoliceCar(this.scene)),
      (this.spray = createSpray(this.scene)),
      (this.resize = () => {
        (this.renderer.setSize(innerWidth, innerHeight, false),
          (this.camera.aspect = innerWidth / innerHeight),
          this.camera.updateProjectionMatrix());
      }),
      addEventListener("resize", this.resize),
      this.resize());
  }
  frame(trip, depot, load, dt, driverId) {
    var view;
    const camera = this.camera,
      terrain = this.terrain,
      van = trip?.van,
      vanBody = this.van.body;
    ((!trip || trip.active) && (this.timer += dt),
      this.van.update(
        van,
        terrain,
        load,
        depot,
        this.cabin && !!van,
        trip?.honk,
      ),
      this.people(
        trip,
        trip?.time ?? this.timer,
        driverId,
        this.cargoView,
        !!trip && this.cabin && van.upright > 0.36,
      ),
      this.police(trip?.patrol, this.timer, terrain),
      this.guard(trip?.guard, this.timer, terrain),
      this.spray(van, dt));
    const vanPos = vanBody.position;
    if (
      (van &&
        (view = camera.view) != null &&
        view.enabled &&
        camera.clearViewOffset(),
      van)
    )
      if (trip.walking) (updateWalkView(camera, trip), (this.snap = true));
      else if (this.cabin && van.upright > 0.36)
        ((camera.fov = 77),
          camera.position
            .set(-0.49, 0.955, -1.041)
            .applyQuaternion(vanBody.quaternion)
            .add(vanPos),
          (camera.position.y = Math.max(
            camera.position.y,
            terrain.height(camera.position.x, camera.position.z) + 0.48,
          )),
          camera.quaternion.copy(vanBody.quaternion),
          camera.rotateX(-0.086),
          (this.snap = true));
      else {
        camera.fov = 57 + Math.min(7, van.speed * 0.24);
        const yaw = van.yaw,
          forward = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)),
          target = vanPos.clone().add(new Vector3(0, 1.346, 0));
        target.y = Math.max(target.y, terrain.height(target.x, target.z) + 1.1);
        const desired = target
          .clone()
          .addScaledVector(forward, -(8.75 + van.speed * 0.045));
        ((desired.y += 2.48),
          !this.snap &&
            desired.distanceTo(camera.position) < 16 &&
            desired.lerp(camera.position, Math.exp(-8 * dt)),
          (this.snap = false),
          camera.position.copy(
            resolveCameraCollision(terrain, target, desired),
          ));
        const lookAt = target.clone().addScaledVector(forward, 4.27);
        ((lookAt.y +=
          clamp(
            (terrain.height(lookAt.x, lookAt.z) -
              terrain.height(vanPos.x, vanPos.z)) *
              0.66,
            -0.82,
            1.44,
          ) - 0.427),
          camera.lookAt(lookAt));
      }
    else {
      const orbit = this.timer * 0.15,
        narrow = innerWidth <= 620,
        zoom = narrow
          ? Math.max(1, 0.74 / camera.aspect)
          : Math.max(1, 1.61 / camera.aspect);
      camera.fov = narrow ? 61 : 43;
      const angle = 0.81 + Math.sin(orbit) * 0.098;
      (camera.position
        .copy(vanPos)
        .add(
          new Vector3(
            Math.sin(angle) * 10.42,
            2.96 + Math.cos(orbit) * 0.22,
            -Math.cos(angle) * 10.42,
          ).multiplyScalar(zoom),
        ),
        this.cargoView &&
          camera.position
            .copy(vanPos)
            .add(new Vector3(2.45, 7.1, 6.7).multiplyScalar(zoom)),
        camera.lookAt(vanPos.x, vanPos.y + 0.39, vanPos.z));
      const shift = clamp(
        0.21 + Math.max(0, 1040 - innerWidth) * 16e-5,
        0.21,
        0.276,
      );
      (camera.setViewOffset(
        innerWidth,
        innerHeight,
        narrow ? 0 : -innerWidth * shift,
        narrow ? innerHeight * 0.34 : 0,
        innerWidth,
        innerHeight,
      ),
        (this.snap = true));
    }
    (camera.updateProjectionMatrix(),
      this.environment(camera, trip, depot, this.timer));
    const fogDensity = this.scene.fog.density;
    ((document.getElementById("glare").style.opacity =
      van?.beam === 2 && !(trip != null && trip.walking)
        ? String(clamp((fogDensity - 0.0098) * 69, 0, 0.57))
        : 0),
      this.renderer.render(this.scene, camera));
  }
}

export { GameRenderer };
