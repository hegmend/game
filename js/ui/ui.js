/*
 * Інтерфейс: меню, екрани, HUD. HTML-розмітка генерується тут
 * і вставляється в <main id="ui"> з index.html.
 */
import { CHECKPOINT, DEPOTS, SURFACES, UNLOAD_POINT } from "../game/map.js";
import { DRIVERS } from "../game/walk.js";
import {
  computeLoad,
  formatMoney,
  GOODS,
  MAX_CARGO_KG,
} from "../game/cargo.js";
import { drawMap } from "./minimap.js";
import { actionLabel, CONTROLS, keyLabel } from "./input.js";

const byId = (id) => document.getElementById(id),
  kbd = (action) => "<kbd>" + keyLabel(action) + "</kbd>",
  button = (action, html, className = "") =>
    '<button class="' +
    className +
    '" data-act="' +
    action +
    '">' +
    html +
    "</button>",
  infoLine = (label, value) =>
    '<div class="line"><span>' + label + "</span><b>" + value + "</b></div>",
  percent = (fraction) => Math.round(fraction * 100) + "%",
  icon = (path) =>
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
    path +
    '"/></svg>',
  DEPOT_ICONS = [
    icon("M7 21 10 3m7 18-3-18M12 6v2m0 4v3m0 4v2M3 21 7 3m14 18L17 3"),
    icon("m9 3-5 8h2l-4 6h14l-4-6h2zM9 17v4m9-15 4 7h-2l3 5h-6"),
    icon("M3 21V4h4l1 9 6-5v5l7-5v13H3zm4-4h1m4 0h1m4 0h1"),
  ],
  ICON_CRATE = icon("m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7 5l9 5"),
  ICON_FUEL = icon(
    "M2 21h13M4 21V3h9v18M5 10h7m1 4h3v3a2 2 0 0 0 4 0V9l-4-5m2 3v4h2",
  ),
  ICON_TEMP = icon(
    "M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zm7-8h3m-3 4h2M12 12v6",
  ),
  ICON_BATTERY = icon("M2 7h18v12H2zM5 7V4h2v3m8 0V4h2v3m-3 6h3M5 13h4m-2-2v4"),
  ICON_MOON = icon("M20 15A9 9 0 0 1 9 3a9.2 9.2 0 1 0 11 12Z");

function controlsHelpHtml() {
  return (
    '<h2>Керування</h2><div class="keys">' +
    Object.keys(CONTROLS)
      .map(
        (action) =>
          "<div>" + kbd(action) + " " + actionLabel(action) + "</div>",
      )
      .join("") +
    "</div><p>Щоб зупинитися, тримай " +
    kbd("reverse") +
    ". Для заднього ходу відпусти клавішу й натисни її ще раз після зупинки.</p><p>Пішки затисни ліву кнопку миші, щоб оглянутися. Коліщатко змінює відстань камери. Сідай у бус поруч із ним. Виходити можна після зупинки.</p><p>На півночі зупинись у зеленому колі. На трасі пригальмуй перед шлагбаумом до 18 км/год. Об’їзна проходить західним лісом. У багнюці тримай понижену передачу.</p><p>Щоб перечекати патруль, зупинись за межами дороги, вимкни світло й двигун. Евакуація триває 4 секунди й коштує $120.</p>"
  );
}

class GameUI {
  constructor(onAction) {
    ((this.root = byId("ui")),
      this.root.addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-act]");
        if (!btn || btn.disabled) return;
        const action = btn.dataset.act;
        (btn.blur(), onAction(action));
      }),
      (this.cache = ""),
      (this.slot = -1));
  }
  put(mode, html) {
    ((document.body.dataset.mode = mode),
      (this.root.innerHTML = html),
      (this.cache = mode));
  }
  menu(depot, slots, declareIllegal, showHelp, cargoView, driverId) {
    const load = computeLoad(slots, depot, declareIllegal),
      canStart = load.kg > 0 && load.kg <= MAX_CARGO_KG,
      slotsHtml = slots
        .map((sku, i) => {
          const good = GOODS[sku];
          return button(
            "slot" + i,
            '<span class="boxicon" style="color:' +
              (good?.color || "#7794a8") +
              '">' +
              (good ? ICON_CRATE : "＋") +
              "</span><span>" +
              (good?.name || "Вільно") +
              "<small>" +
              (good
                ? good.kg +
                  " кг" +
                  (good.legal ? "" : ' <span class="bad">· ризик</span>')
                : "Додати ящик") +
              "</small></span>",
            (i === this.slot ? "active " : "") + "slot",
          );
        })
        .join("");
    let sheet = "";
    (this.slot >= 0 &&
      (sheet =
        '<div class="sheet"><article class="panel"><div class="section">Місце ' +
        (this.slot + 1) +
        " · " +
        (this.slot % 2 ? "праворуч" : "ліворуч") +
        "</div><h2>Обери вантаж</h2>" +
        GOODS.map((good, i) =>
          button(
            "sku" + i,
            '<span style="color:' +
              good.color +
              '">' +
              ICON_CRATE +
              "</span><span>" +
              good.name +
              "<small>" +
              (good.legal ? "Легальний товар" : "Заборонений товар") +
              "</small></span><em>" +
              good.kg +
              " кг</em><b>" +
              formatMoney(good.price * depot.rate) +
              "</b>",
            "pick",
          ),
        ).join("") +
        '<div class="buttons">' +
        button("sku-1", "Звільнити місце") +
        button("close", "Скасувати") +
        "</div></article></div>"),
      showHelp &&
        (sheet =
          '<div class="sheet"><article class="panel wide">' +
          controlsHelpHtml() +
          button("close", "Назад", "primary") +
          "</article></div>"));
    let shiftSide = load.com.x < 0 ? "ліворуч" : "праворуч";
    this.put(
      "menu",
      '<div class="shade"></div><div class="menu"><div class="wordmark"><div class="brand">' +
        ICON_MOON +
        ' СІРА ЗОНА</div><h1>НІЧНИЙ РЕЙС</h1></div><div class="section">Склад відправлення</div><div class="tabs">' +
        DEPOTS.map((depot, i) =>
          button(
            "depot" + i,
            DEPOT_ICONS[i] + depot.short,
            depot === depot ? "active" : "",
          ),
        ).join("") +
        '</div><div class="description"><b>' +
        depot.name +
        "</b><strong>×" +
        depot.rate.toFixed(2).replace(".", ",") +
        "</strong><small>" +
        depot.desc +
        '</small></div><div class="section row"><span>Кузов · ' +
        load.crates.length +
        ' із 6</span><span class="' +
        (load.kg > MAX_CARGO_KG ? "bad" : "") +
        '">' +
        load.kg +
        " / " +
        MAX_CARGO_KG +
        ' кг</span></div><div class="slots">' +
        slotsHtml +
        '</div><div class="balance">Зміщення центру мас · ' +
        (Math.abs(load.com.x) < 0.005
          ? "по центру"
          : Math.round(Math.abs(load.com.x) * 100) + " см " + shiftSide) +
        "</div>" +
        (load.illegal
          ? button(
              "declare",
              '<i class="tick">' +
                (declareIllegal ? "✓" : "") +
                "</i> Вказати заборонений товар у накладній",
              "check",
            )
          : '<div class="check legal">' +
            (load.legal
              ? "✓　Легальний вантаж у накладній"
              : "Накладна порожня") +
            "</div>") +
        '<div class="total"><div><small>Оплата за доставку</small><b>' +
        formatMoney(load.price) +
        '</b></div><button data-act="start" class="primary" ' +
        (canStart ? "" : "disabled") +
        ">" +
        (canStart
          ? "Почати рейс"
          : load.kg
            ? "Перевантаження"
            : "Додай вантаж") +
        "</button></div></div>" +
        button("help", "?　Керування", "help") +
        '<div class="destination"><div class="select-driver">' +
        button("prev", "‹", "prev") +
        "<span><small>Водій</small><b>" +
        DRIVERS[driverId].name +
        "</b></span>" +
        button("next", "›", "next") +
        "</div>" +
        button(
          "preview",
          kbd("view") + (cargoView ? "Оглянути бус" : "Оглянути кузов"),
          "preview",
        ) +
        "</div>" +
        sheet,
    );
  }
  panel(trip) {
    const state = trip.state;
    let html = "";
    if (
      (state === "pause" &&
        (html =
          controlsHelpHtml() +
          '<div class="buttons">' +
          button("menu", "Завершити рейс") +
          button("resume", "Продовжити", "primary") +
          "</div>"),
      state === "recover" &&
        (html =
          "<h2>Евакуація буса</h2><p>Повернення на останню безпечну ділянку дороги.</p>" +
          infoLine("Вартість", "-$120") +
          '<strong id="seconds"></strong>'),
      state === "map" &&
        (html =
          '<h2>Карта району</h2><canvas id="bigmap" width="650" height="920"></canvas><p>Світла лінія позначає трасу, пунктир веде через ліс. Блакитна стрілка показує твій напрямок. Біля припаркованого буса є жовта позначка.</p>' +
          button("map", kbd("map") + " Закрити карту")),
      state === "inspection")
    ) {
      const load = trip.load;
      html =
        '<div class="section">КПП · Сіра зона</div><h2>Перевірка вантажу</h2>' +
        infoLine("У кузові", load.crates.length + " шт. · " + load.kg + " кг") +
        infoLine("У накладній", load.declared.length + " шт.") +
        infoLine("Заборонений товар", load.illegal + " шт.") +
        infoLine("Імовірність огляду", percent(trip.risk)) +
        "<p>" +
        (trip.declare && load.illegal
          ? "Заборонений товар зазначено в документах. Його виявлять одразу."
          : load.illegal
            ? "Під час огляду знайдуть незадекларовані ящики."
            : "Усі товари відповідають накладній.") +
        "</p>" +
        ["papers", "pay", "flee"]
          .map((action, i) =>
            button(
              action,
              kbd(action) +
                actionLabel(action) +
                "<small>" +
                [
                  "Без оплати",
                  "$160 · успіх " + percent(trip.bribery),
                  "-$220 · погоня",
                ][i] +
                "</small>",
              "choice",
            ),
          )
          .join("");
    }
    if (state === "result") {
      const result = trip.result;
      html =
        '<div class="section">' +
        (result.success ? "Доставку прийнято" : "Доставку зірвано") +
        "</div><h2>" +
        result.title +
        "</h2>" +
        infoLine("Відстань", Math.round(trip.van.travel) + " м") +
        infoLine("Пальне витрачено", (8 - trip.van.fuel).toFixed(2) + " л") +
        infoLine("Оплата", formatMoney(result.gross)) +
        [...new Set(trip.fines.map((fine) => fine[0]))]
          .map((reason) =>
            infoLine(
              reason,
              formatMoney(
                -trip.fines.reduce(
                  (sum, fine) => sum + (fine[0] === reason ? fine[1] : 0),
                  0,
                ),
              ),
            ),
          )
          .join("") +
        '<div class="net ' +
        (result.net < 0 ? "bad" : "") +
        '">' +
        formatMoney(result.net) +
        '</div><div class="buttons">' +
        button("retry", "Повторити рейс", "primary") +
        button("menu", "Обрати інший склад") +
        "</div>";
    }
    (this.put(
      state,
      '<div class="sheet"><article class="panel ' +
        (state === "pause" ? "wide" : "") +
        '">' +
        html +
        "</article></div>",
    ),
      state === "map" && drawMap(byId("bigmap"), trip, true));
  }
  walking(trip) {
    this.cache !== "walk" &&
      this.put(
        "walk",
        '<section class="lefttop glass"><div class="row"><b id="target"></b>' +
          kbd("map") +
          '</div><canvas width="396" height="320" id="minimap"></canvas><div id="risk"></div></section><section class="righttop glass" id="bill"></section><section class="notice glass" id="notice"></section><section class="leftbottom glass footkeys"><div>' +
          kbd("throttle") +
          " " +
          kbd("left") +
          " " +
          kbd("reverse") +
          " " +
          kbd("right") +
          "</div><div>" +
          kbd("low") +
          " Біг　" +
          kbd("hand") +
          " Стрибок</div><div>" +
          kbd("lights") +
          " Ліхтарик　" +
          kbd("horn") +
          ' Помахати</div></section><section class="rightbottom glass footkeys"><div>Затисни ЛКМ, щоб оглянутися</div><div>Коліщатко · відстань камери</div></section><button class="board" data-act="board">' +
          kbd("board") +
          " Сісти в бус</button>",
      );
    const walk = trip.walk,
      hero = walk.hero,
      canBoard = walk.canBoard;
    this.root.querySelector(".board").hidden = !canBoard;
    const distance = Math.ceil(walk.distanceToVan);
    ((byId("target").textContent = canBoard
      ? "Бус поруч"
      : "До буса · " + distance + " м"),
      (byId("bill").innerHTML =
        "<b>" + DRIVERS[hero.id].name + "</b> · Пішки　" + kbd("pause")),
      drawMap(byId("minimap"), trip));
    const threat = trip.threat;
    byId("risk").innerHTML =
      threat.mode === "pursuit"
        ? '<span class="bad">Погоня за бусом</span>'
        : SURFACES[walk.floor].name + (walk.torch ? " · Ліхтарик" : "");
    const notice = trip.noticeTime > 0 ? trip.brief : "";
    ((byId("notice").textContent = notice), (byId("notice").hidden = !notice));
  }
  hud(trip) {
    var pursuerView, threatView;
    if (trip.state === "walk") {
      this.walking(trip);
      return;
    }
    if (
      (this.cache !== trip.state &&
        (trip.state !== "drive"
          ? this.panel(trip)
          : this.put(
              "drive",
              '<section class="lefttop glass"><div class="row"><b id="target"></b>' +
                kbd("map") +
                '</div><canvas width="396" height="320" id="minimap"></canvas><div id="risk"></div></section><section class="righttop glass" id="bill"></section><section class="notice glass" id="notice"></section><section class="leftbottom glass" id="meter"></section><section class="rightbottom glass" id="resources"></section>',
            )),
      trip.state === "recover" &&
        (byId("seconds").textContent = Math.ceil(trip.recovery) + " с"),
      trip.state !== "drive")
    )
      return;
    const van = trip.van,
      threat = trip.threat,
      goal = trip.goal,
      distance = Math.hypot(goal[0] - van.position.x, goal[1] - van.position.z),
      heading = ["Пн", "Пн-Сх", "Сх", "Пд-Сх", "Пд", "Пд-Зх", "Зх", "Пн-Зх"][
        (8 + Math.round((-van.yaw * 4) / Math.PI)) % 8
      ];
    ((byId("target").textContent =
      (goal === CHECKPOINT ? "КПП" : "Фініш") +
      " · " +
      Math.round(distance) +
      " м"),
      drawMap(byId("minimap"), trip));
    const chased = threat.mode === "pursuit";
    ((byId("risk").innerHTML = chased
      ? '<span class="bad">Переслідування · ' +
        Math.round(
          ((pursuerView = threat.view) == null
            ? undefined
            : pursuerView.dist) || 0,
        ) +
        " м</span>"
      : threat.alert > 0.02
        ? "Увага патруля · " + percent(threat.alert)
        : (threatView = threat.view) != null &&
            threatView.dark &&
            (threat.view.offRoad || threat.view.cover)
          ? "Світломаскування"
          : heading + " · " + SURFACES[van.surface].name),
      (byId("bill").innerHTML =
        "<b>" +
        formatMoney(trip.load.price - trip.costs) +
        "</b> · " +
        trip.load.kg +
        " кг　" +
        kbd("pause")),
      (byId("meter").innerHTML =
        '<div class="reading">' +
        Math.round(van.speed * 3.6) +
        "<small>км/год</small> <strong>" +
        (van.hand
          ? "Ручник"
          : van.braking
            ? "Гальмо"
            : van.engine
              ? van.gear === -1
                ? "Задня"
                : van.low
                  ? "Понижена"
                  : "Пряма"
              : "Вимк.") +
        '</strong></div><div class="assist">' +
        kbd("ignition") +
        " Двигун　" +
        kbd("lights") +
        " " +
        ["Без фар", "Ближні", "Дальні"][van.beam] +
        "　" +
        kbd("view") +
        " Камера</div>" +
        (van.speed < 0.52
          ? '<div class="assist">' + kbd("board") + " Вийти з буса</div>"
          : "")),
      (byId("resources").innerHTML = [
        [ICON_FUEL, van.fuel.toFixed(1) + " л", van.fuel < 1],
        [ICON_TEMP, Math.round(van.temp) + " °C", van.temp > 104],
        [ICON_BATTERY, Math.round(van.battery) + "%", van.battery < 12],
      ]
        .map(
          ([svg, text, warn]) =>
            '<span class="' +
            (warn ? "bad" : "") +
            '">' +
            svg +
            text +
            "</span>",
        )
        .join("")));
    let notice = trip.noticeTime > 0 ? trip.brief : "";
    (van.upright < 0.42
      ? (notice = kbd("recover") + " Евакуація · 4 с · -$120")
      : van.cooldown
        ? (notice = "Перегрів · зачекай до 94 °C")
        : chased && threat.intercept > 0.2
          ? (notice = "Перехоплення · набери швидкість")
          : goal === UNLOAD_POINT && distance < 14
            ? (notice = "Зупинись у зеленому колі")
            : goal === CHECKPOINT && distance < 47
              ? (notice = "КПП · знизь швидкість до 18 км/год")
              : van.surface === "mud" && !van.low
                ? (notice = kbd("low") + " Утримуй понижену")
                : !van.engine &&
                  !notice &&
                  (notice = kbd("ignition") + " Завести двигун"),
      (byId("notice").innerHTML = notice),
      (byId("notice").hidden = !notice));
  }
}

export { GameUI };
