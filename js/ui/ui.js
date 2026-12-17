/*
 * Інтерфейс: вставляє розмітку меню, панелей і HUD у <main id="ui"> з index.html
 * й оновлює змінні частини HUD. Самі тексти й розмітка — у menu-view.js,
 * panels.js, hud-text.js і html.js.
 */
import { DRIVERS } from "../game/walk.js";
import { TripState } from "../game/states.js";
import { drawMap } from "./minimap.js";
import { kbd } from "./html.js";
import { menuHtml } from "./menu-view.js";
import { panelHtml } from "./panels.js";
import {
  billHtml,
  driveNoticeHtml,
  driveStatusHtml,
  goalText,
  meterHtml,
  resourcesHtml,
  walkStatusHtml,
} from "./hud-text.js";

const byId = (id) => document.getElementById(id);
const WIDE = "\u3000";

/** Ліва верхня картка: мета, мінікарта, статус. Спільна для обох режимів HUD. */
const MAP_CARD =
  '<section class="lefttop glass"><div class="row"><b id="target"></b>' +
  kbd("map") +
  '</div><canvas width="396" height="320" id="minimap"></canvas><div id="risk"></div></section>' +
  '<section class="righttop glass" id="bill"></section><section class="notice glass" id="notice"></section>';

const DRIVE_HUD =
  MAP_CARD +
  '<section class="leftbottom glass" id="meter"></section><section class="rightbottom glass" id="resources"></section>';

const WALK_HUD =
  MAP_CARD +
  `<section class="leftbottom glass footkeys"><div>${kbd("throttle")} ${kbd("left")} ${kbd("reverse")} ${kbd("right")}</div>` +
  `<div>${kbd("low")} Біг${WIDE}${kbd("hand")} Стрибок</div>` +
  `<div>${kbd("lights")} Ліхтарик${WIDE}${kbd("horn")} Помахати</div></section>` +
  '<section class="rightbottom glass footkeys"><div>Затисни ЛКМ, щоб оглянутися</div><div>Коліщатко · відстань камери</div></section>' +
  `<button class="board" data-act="board">${kbd("board")} Сісти в бус</button>`;

class GameUI {
  /** @param onAction  викликається з назвою дії при натисканні кнопки */
  constructor(onAction) {
    this.root = byId("ui");
    this.root.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-act]");
      if (!btn || btn.disabled) return;
      btn.blur();
      onAction(btn.dataset.act);
    });
    /** Який екран зараз вставлено (щоб не перебудовувати DOM щокадру). */
    this.cache = "";
  }

  /** Замінити вміст інтерфейсу; `mode` також іде в body[data-mode] для CSS. */
  put(mode, html) {
    document.body.dataset.mode = mode;
    this.root.innerHTML = html;
    this.cache = mode;
  }

  menu(menuState, cargoView) {
    this.put("menu", menuHtml(menuState, cargoView));
  }

  panel(trip) {
    this.put(trip.state, panelHtml(trip));
    if (trip.state === TripState.MAP) drawMap(byId("bigmap"), trip, true);
  }

  setNotice(html, asText = false) {
    const el = byId("notice");
    if (asText) el.textContent = html;
    else el.innerHTML = html;
    el.hidden = !html;
  }

  walking(trip) {
    if (this.cache !== TripState.WALK) this.put(TripState.WALK, WALK_HUD);
    const { walk } = trip;
    const canBoard = walk.canBoard;
    this.root.querySelector(".board").hidden = !canBoard;
    byId("target").textContent = canBoard
      ? "Бус поруч"
      : "До буса · " + Math.ceil(walk.distanceToVan) + " м";
    byId("bill").innerHTML =
      `<b>${DRIVERS[walk.hero.id].name}</b> · Пішки${WIDE}` + kbd("pause");
    drawMap(byId("minimap"), trip);
    byId("risk").innerHTML = walkStatusHtml(walk, trip.threat);
    this.setNotice(trip.noticeTime > 0 ? trip.brief : "", true);
  }

  driving(trip) {
    const { van } = trip;
    const goal = trip.goal;
    const distance = Math.hypot(
      goal[0] - van.position.x,
      goal[1] - van.position.z,
    );
    byId("target").textContent = goalText(goal, distance);
    drawMap(byId("minimap"), trip);
    byId("risk").innerHTML = driveStatusHtml(van, trip.threat);
    byId("bill").innerHTML = billHtml(trip);
    byId("meter").innerHTML = meterHtml(van);
    byId("resources").innerHTML = resourcesHtml(van);
    this.setNotice(driveNoticeHtml(trip, goal, distance));
  }

  /** Оновити інтерфейс під поточний стан рейсу. */
  hud(trip) {
    if (trip.state === TripState.WALK) {
      this.walking(trip);
      return;
    }
    if (this.cache !== trip.state) {
      if (trip.state === TripState.DRIVE) this.put(TripState.DRIVE, DRIVE_HUD);
      else this.panel(trip);
    }
    if (trip.state === TripState.RECOVER) {
      byId("seconds").textContent = Math.ceil(trip.recovery) + " с";
    }
    if (trip.state === TripState.DRIVE) this.driving(trip);
  }
}

export { GameUI };
