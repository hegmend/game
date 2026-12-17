/*
 * Керування: розкладка клавіш (CONTROLS) і обробка клавіатури.
 */
import { isActiveState } from "../game/states.js";
const CONTROLS = Object.freeze({
  throttle: [["KeyW", "ArrowUp"], "W / ↑", "Газ / вперед"],
  reverse: [["KeyS", "ArrowDown"], "S / ↓", "Гальмо / назад"],
  left: [["KeyA", "ArrowLeft"], "A / ←", "Ліворуч"],
  right: [["KeyD", "ArrowRight"], "D / →", "Праворуч"],
  hand: [["Space"], "Пробіл", "Ручник / стрибок"],
  low: [["ShiftLeft", "ShiftRight"], "Shift", "Понижена / біг"],
  lights: [["KeyL"], "L", "Фари / ліхтарик"],
  ignition: [["KeyI"], "I", "Двигун"],
  view: [["KeyV"], "V", "Камера"],
  horn: [["KeyH"], "H", "Сигнал / помахати"],
  board: [["KeyF"], "F", "Сісти / вийти з буса"],
  recover: [["KeyR"], "R", "Евакуація"],
  map: [["KeyM"], "M", "Карта"],
  pause: [["Escape"], "Esc", "Пауза"],
  papers: [["Digit1", "Numpad1"], "1", "Показати документи"],
  pay: [["Digit2", "Numpad2"], "2", "Запропонувати хабар"],
  flee: [["Digit3", "Numpad3"], "3", "Прорватися"],
});

const keyLabel = (action) => CONTROLS[action][1];
const actionLabel = (action) => CONTROLS[action][2];

function createKeyState(onAction) {
  const pressed = new Set();
  const keyToAction = new Map();
  const opposite = {
    left: "right",
    right: "left",
    throttle: "reverse",
    reverse: "throttle",
  };
  for (const [action, [codes]] of Object.entries(CONTROLS)) {
    for (const code of codes) {
      keyToAction.set(code, action);
    }
  }
  const isHeld = (action) =>
    CONTROLS[action][0].some((code) => pressed.has(code));
  const clear = () => pressed.clear();
  function press(code, isRepeat = false) {
    const action = keyToAction.get(code);
    if (!action || isRepeat || pressed.has(code)) {
      return;
    }
    const oppositeAction = opposite[action];
    if (oppositeAction) {
      for (const otherCode of CONTROLS[oppositeAction][0]) {
        pressed.delete(otherCode);
      }
    }
    const firstPress = !isHeld(action);
    pressed.add(code);
    if (firstPress) {
      onAction(action);
    }
  }
  function release(code) {
    pressed.delete(code);
  }
  return {
    press: press,
    release: release,
    held: isHeld,
    clear: clear,
    known: (code) => keyToAction.has(code),
  };
}

function bindInput(onAction, onReset) {
  const keys = createKeyState(onAction);
  const codeOf = (event) =>
    keys.known(event.code)
      ? event.code
      : event.key === " "
        ? "Space"
        : event.key === "Shift"
          ? event.location === 2
            ? "ShiftRight"
            : "ShiftLeft"
          : /^[a-z]$/i.test(event.key)
            ? "Key" + event.key.toUpperCase()
            : event.key;
  window.addEventListener(
    "keydown",
    (event) => {
      const code = codeOf(event);
      if (!(
        !keys.known(code) ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        (event.target instanceof HTMLButtonElement &&
          code === "Space" &&
          !isActiveState(document.body.dataset.mode))
      )) {
        event.preventDefault();
        keys.press(code, event.repeat);
      }
    },
    true,
  );
  window.addEventListener(
    "keyup",
    (event) => keys.release(codeOf(event)),
    true,
  );
  function reset() {
    keys.clear();
    onReset();
  }
  window.addEventListener("blur", reset);
  window.addEventListener("pagehide", reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      reset();
    }
  });
  document.addEventListener("contextmenu", reset, true);
  document.addEventListener("pointercancel", keys.clear, true);
  return keys;
}

export { actionLabel, bindInput, CONTROLS, createKeyState, keyLabel };
