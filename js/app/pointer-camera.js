/*
 * Камера пішого режиму мишею: затиснути ліву кнопку й вести — огляд,
 * коліщатко — відстань камери до героя.
 */

const LOOK_SPEED_X = 0.006;
const LOOK_SPEED_Y = 0.004;
const PITCH_MIN = -0.09;
const PITCH_MAX = 0.94;
const ZOOM_SPEED = 0.004;
const DISTANCE_MIN = 2.55;
const DISTANCE_MAX = 8;

const clampValue = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * @param root     елемент, що ловить мишу (шар інтерфейсу)
 * @param getWalk  () => WalkMode, якщо зараз пішки, інакше null
 * @returns {{ reset(): void }}  reset() — забути поточне перетягування
 */
export function bindPointerCamera(root, getWalk) {
  let drag = null;

  root.addEventListener("pointerdown", (event) => {
    if (!getWalk() || event.target.closest("button")) return;
    root.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });

  root.addEventListener("pointermove", (event) => {
    const walk = getWalk();
    if (!walk || drag?.id !== event.pointerId) return;
    walk.camera -= (event.clientX - drag.x) * LOOK_SPEED_X;
    walk.pitch = clampValue(
      walk.pitch + (event.clientY - drag.y) * LOOK_SPEED_Y,
      PITCH_MIN,
      PITCH_MAX,
    );
    drag.x = event.clientX;
    drag.y = event.clientY;
  });

  root.addEventListener("lostpointercapture", () => {
    drag = null;
  });

  root.addEventListener(
    "wheel",
    (event) => {
      const walk = getWalk();
      if (!walk) return;
      event.preventDefault();
      walk.distance = clampValue(
        walk.distance + event.deltaY * ZOOM_SPEED,
        DISTANCE_MIN,
        DISTANCE_MAX,
      );
    },
    { passive: false },
  );

  return {
    reset() {
      drag = null;
    },
  };
}
