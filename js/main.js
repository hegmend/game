/*
 * Точка входу: створює світ, рендерер, інтерфейс і запускає головний ігровий цикл.
 */
import { DEPOTS } from "./game/map.js";
import { Terrain } from "./game/terrain.js";
import { computeLoad } from "./game/cargo.js";
import { FIXED_STEP } from "./game/van.js";
import { Trip } from "./game/trip.js";
import { GameRenderer } from "./render/renderer.js";
import { bindInput } from "./ui/input.js";
import { GameUI } from "./ui/ui.js";

function main() {
  const terrain = new Terrain(),
    renderer = new GameRenderer(document.getElementById("world"), terrain);
  let trip = null,
    depot = DEPOTS[0],
    previewLoad,
    slots = depot.load.slice(),
    declareIllegal = true,
    showHelp = false,
    driverId = 0,
    lastTime = performance.now(),
    accumulator = 0,
    lastHud = 0,
    audio;
  const ui = new GameUI(onAction);
  let drag = null;
  const keys = bindInput(onAction, () => {
      ((drag = null),
        trip != null && trip.active && (trip.pause(), ui.hud(trip)));
    }),
    uiRoot = document.getElementById("ui");
  (uiRoot.addEventListener("pointerdown", (event) => {
    trip?.state !== "walk" ||
      event.target.closest("button") ||
      (uiRoot.setPointerCapture(event.pointerId),
      (drag = { id: event.pointerId, x: event.clientX, y: event.clientY }));
  }),
    uiRoot.addEventListener("pointermove", (event) => {
      trip?.state !== "walk" ||
        drag?.id !== event.pointerId ||
        ((trip.walk.camera -= (event.clientX - drag.x) * 0.006),
        (trip.walk.pitch = Math.min(
          0.94,
          Math.max(-0.09, trip.walk.pitch + (event.clientY - drag.y) * 0.004),
        )),
        (drag.x = event.clientX),
        (drag.y = event.clientY));
    }),
    uiRoot.addEventListener("lostpointercapture", () => {
      drag = null;
    }),
    uiRoot.addEventListener(
      "wheel",
      (event) => {
        trip?.state === "walk" &&
          (event.preventDefault(),
          (trip.walk.distance = Math.min(
            8,
            Math.max(2.55, trip.walk.distance + event.deltaY * 0.004),
          )));
      },
      { passive: false },
    ));
  function showMenu() {
    ((previewLoad = computeLoad(slots, depot, declareIllegal)),
      ui.menu(
        depot,
        slots,
        declareIllegal,
        showHelp,
        renderer.cargoView,
        driverId,
      ));
  }
  function playHorn() {
    if (window.AudioContext) {
      (audio ?? (audio = new AudioContext()),
        audio.state === "suspended" && audio.resume());
      for (const delay of [0, 0.18]) {
        const osc = audio.createOscillator(),
          gain = audio.createGain(),
          start = audio.currentTime + delay;
        ((osc.type = "sawtooth"),
          osc.frequency.setValueAtTime(381, start),
          osc.frequency.exponentialRampToValueAtTime(177, start + 0.18),
          gain.gain.setValueAtTime(0, start),
          gain.gain.linearRampToValueAtTime(0.068, start + 0.022),
          gain.gain.exponentialRampToValueAtTime(1e-4, start + 0.219),
          osc.connect(gain),
          gain.connect(audio.destination),
          osc.start(start),
          osc.stop(start + 0.24));
      }
    }
  }
  function onAction(action) {
    if (action === "start" || action === "retry") {
      (trip == null || trip.dispose(),
        keys.clear(),
        (renderer.cabin = false),
        (renderer.snap = true),
        (trip = new Trip(
          terrain,
          depot,
          slots,
          declareIllegal,
          Math.random,
          driverId,
        )),
        (accumulator = 0),
        ui.hud(trip));
      return;
    }
    if (action === "menu") {
      (trip == null || trip.dispose(),
        (trip = null),
        (renderer.cabin = false),
        keys.clear(),
        showMenu());
      return;
    }
    if (!trip) {
      if (action === "pause" || action === "close")
        ((showHelp = false), (ui.slot = -1));
      else if (action === "help") showHelp = true;
      else if (action === "next" || action === "prev")
        ((driverId = (driverId + (action === "next" ? 1 : 2)) % 3),
          (renderer.cargoView = false),
          (renderer.timer = 0));
      else if (action === "preview" || action === "view")
        renderer.cargoView = !renderer.cargoView;
      else if (action.startsWith("depot"))
        ((depot = DEPOTS[+action.slice(5)]),
          (slots = depot.load.slice()),
          (declareIllegal = depot.start !== 2));
      else if (action.startsWith("slot")) ui.slot = +action.slice(4);
      else if (action.startsWith("sku"))
        ((slots[ui.slot] = +action.slice(3)), (ui.slot = -1));
      else if (action === "declare") declareIllegal = !declareIllegal;
      else return;
      showMenu();
      return;
    }
    (trip.state === "drive" &&
      action === "view" &&
      (renderer.cabin = !renderer.cabin),
      trip.state === "drive" && action === "horn" && playHorn(),
      action === "pause" && trip.state === "map" && (action = "map"));
    const wasWalking = trip.walking,
      prevState = trip.state;
    (trip.action(action === "resume" ? "pause" : action),
      prevState !== trip.state &&
        (keys.clear(), (drag = null), (accumulator = 0)),
      wasWalking !== trip.walking &&
        ((renderer.snap = true), (renderer.cabin = false)),
      ui.hud(trip));
  }
  function loop(now) {
    const dt = Math.max(0, Math.min(0.16, (now - lastTime) / 1e3));
    if (((lastTime = now), trip)) {
      for (accumulator += dt; accumulator >= FIXED_STEP;) {
        const prevState = trip.state;
        if (
          (trip.step(keys.held),
          (accumulator -= FIXED_STEP),
          trip.state !== prevState)
        ) {
          (keys.clear(), (drag = null), (accumulator = 0));
          break;
        }
      }
      (now - lastHud > 65 || ui.cache !== trip.state) &&
        (ui.hud(trip), (lastHud = now));
    }
    (renderer.frame(trip, depot, trip?.load || previewLoad, dt, driverId),
      requestAnimationFrame(loop));
  }
  (showMenu(), requestAnimationFrame(loop));
}

try {
  main();
} catch (error) {
  throw (
    (document.getElementById("ui").textContent =
      "Помилка запуску. Перевір підтримку WebGL 2 у браузері. " +
      error.message),
    error
  );
}
