/*
 * Точка входу: створює гру й запускає головний цикл.
 * Уся логіка — у js/app/game.js; тут лише старт і повідомлення про помилку.
 */
import { Game } from "./app/game.js";

const uiRoot = document.getElementById("ui");

try {
  const game = new Game({ canvas: document.getElementById("world"), uiRoot });
  game.start();
} catch (error) {
  uiRoot.textContent =
    "Помилка запуску. Перевір підтримку WebGL 2 у браузері. " + error.message;
  throw error;
}
