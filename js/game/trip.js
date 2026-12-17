/*
 * Рейс (ігрова сесія): зв'язує рельєф, фургон, патруль і вантаж;
 * стан гри, шлагбаум/КПП, перевірка документів, штрафи, розшук, завершення рейсу.
 */
import { Body, Box, Vec3 } from "cannon-es";
import { clamp } from "./utils.js";
import { CHECKPOINT, UNLOAD_POINT } from "./map.js";
import { WalkMode } from "./walk.js";
import { computeLoad, formatMoney, MAX_CARGO_KG } from "./cargo.js";
import { FIXED_STEP, Van } from "./van.js";
import { PatrolCar } from "./patrol.js";

class Trip {
  constructor(
    terrain,
    depot,
    slots,
    declareIllegal,
    random = Math.random,
    driverId = 0,
  ) {
    if (
      ((this.terrain = terrain),
      (this.depot = depot),
      (this.slots = slots.slice()),
      (this.declare = declareIllegal),
      (this.random = random),
      (this.load = computeLoad(slots, depot, declareIllegal)),
      this.load.kg > MAX_CARGO_KG || !this.load.kg)
    )
      throw Error("Невірна маса вантажу");
    this.sim = terrain.physics();
    const world = this.sim.world;
    ((this.van = new Van(terrain, world, depot, this.load)),
      (this.patrol = new PatrolCar(terrain, world)),
      (this.guard = new PatrolCar(terrain, world, true)),
      (this.units = [this.patrol, this.guard]),
      (this.barrier = new Body({
        mass: 0,
        position: new Vec3(
          CHECKPOINT[0],
          terrain.height(...CHECKPOINT) + 1.02,
          CHECKPOINT[1],
        ),
        shape: new Box(new Vec3(5.15, 0.123, 0.12)),
      })),
      world.addBody(this.barrier),
      (this.time = 0),
      (this.state = "drive"),
      (this.returnTo = "drive"),
      (this.gate = "closed"),
      (this.open = 0),
      (this.fines = []),
      (this.wanted = 0),
      (this.brief = ""),
      (this.noticeTime = 0),
      (this.recovery = 0),
      (this.recoveries = 0),
      (this.lastHit = -20),
      (this.honk = 0),
      (this.bypass = false),
      this.sim.update(depot.x, depot.z));
    for (let i = 0; i < 96; i++)
      (this.van.drive((action) => action === "hand", FIXED_STEP),
        world.step(FIXED_STEP),
        this.van.after(FIXED_STEP));
    ((this.van.travel = 0),
      (this.van.impact = 0),
      (this.driver = driverId),
      (this.walk = new WalkMode(this, driverId)),
      (this.walking = true),
      (this.firstTrip = true),
      (this.state = "walk"),
      (this.van.engine = false),
      (this.van.lights = 0),
      this.van.park());
  }
  get active() {
    return this.state === "drive" || this.state === "walk";
  }
  board() {
    const van = this.van;
    if (this.walking) {
      if (!this.walk.canBoard) {
        this.note("Підійди ближче до буса", 1.6);
        return;
      }
      (this.firstTrip
        ? ((van.engine = true),
          (van.lights = 1),
          (this.firstTrip = false),
          this.note("Доставка на північ · зелений маяк", 3))
        : this.note(van.engine ? "За кермом" : "Двигун заглушено", 1.6),
        van.park(),
        this.walk.stop(),
        (this.walking = false),
        (this.state = "drive"),
        (this.walk.torch = false));
      return;
    }
    if (van.upright < 0.67) {
      this.note("Спочатку постав бус на колеса");
      return;
    }
    if (
      van.speed > 0.52 ||
      Math.abs(van.body.velocity.y) > 0.5 ||
      van.support < 3
    ) {
      this.note("Зупини бус, щоб вийти", 1.7);
      return;
    }
    if (!this.walk.place()) {
      this.note("Немає місця, щоб відчинити двері");
      return;
    }
    (van.park(),
      (this.walking = true),
      (this.state = "walk"),
      this.note(
        van.engine ? "Бус на ручнику · двигун працює" : "Бус на ручнику",
        2,
      ));
  }
  get threat() {
    var patrolView, guardView;
    return this.guard.mode !== "pursuit"
      ? this.patrol
      : this.patrol.mode === "pursuit" &&
          ((patrolView = this.patrol.view) == null
            ? undefined
            : patrolView.dist) <
            ((guardView = this.guard.view) == null ? undefined : guardView.dist)
        ? this.patrol
        : this.guard;
  }
  get costs() {
    return this.fines.reduce((sum, fine) => sum + fine[1], 0);
  }
  get risk() {
    return clamp(
      this.depot.risk +
        0.25 * this.wanted +
        0.18 * this.load.illegal -
        0.049 * this.load.legal,
      0.07,
      0.96,
    );
  }
  get bribery() {
    return clamp(
      0.83 - this.depot.risk * 0.55 - this.wanted * 0.21,
      0.23,
      0.86,
    );
  }
  get goal() {
    return this.gate === "closed" && !this.bypass ? CHECKPOINT : UNLOAD_POINT;
  }
  note(text, seconds = 3) {
    ((this.brief = text), (this.noticeTime = seconds));
  }
  charge(reason, amount) {
    this.fines.push([reason, amount]);
  }
  finish(success, title) {
    ((this.result = {
      success: success,
      title: title,
      gross: success ? this.load.price : 0,
      net: (success ? this.load.price : 0) - this.costs,
    }),
      (this.state = "result"));
  }
  pause() {
    (this.walk.stop(),
      this.state === "pause"
        ? (this.state = this.returnTo)
        : ["drive", "walk", "map"].includes(this.state) &&
          ((this.returnTo = this.state), (this.state = "pause")));
  }
  openGate(how) {
    ((this.gate = how),
      this.sim.world.removeBody(this.barrier),
      (this.state = "drive"),
      how === "broken"
        ? (this.charge("Збитий шлагбаум", 220),
          (this.wanted = 1),
          this.guard.pursue(),
          this.note("Перехоплення · їдь до зеленого маяка", 4))
        : (this.patrol.mode === "pursuit" && this.patrol.release(),
          this.note("Проїзд дозволено · їдь на розвантаження", 4)));
  }
  choice(option) {
    if (this.state !== "inspection") return;
    const load = this.load,
      hidden = load.crates.filter(
        (crate) => !load.declared.includes(crate.sku),
      ).length;
    (option === "papers" &&
      (load.illegal && (!hidden || this.random() < this.risk)
        ? (this.charge("Конфіскація на КПП", 220),
          this.finish(
            false,
            hidden
              ? "Виявлено прихований вантаж"
              : "Вантаж заборонено до ввезення",
          ))
        : this.openGate("clear")),
      option === "pay" &&
        (this.charge("Хабар", 160),
        this.random() < this.bribery
          ? this.openGate("clear")
          : (this.charge("Відмова інспектора", 220),
            this.finish(false, "Інспектор викликав старшого зміни"))),
      option === "flee" && this.openGate("broken"));
  }
  action(action) {
    var patrolView;
    if (action === "pause") {
      this.pause();
      return;
    }
    if (this.state === "inspection") {
      this.choice(action);
      return;
    }
    if (action === "map" && (this.active || this.state === "map")) {
      (this.walk.stop(),
        (this.state =
          this.state === "map" ? (this.walking ? "walk" : "drive") : "map"));
      return;
    }
    if (action === "board" && this.active) {
      this.board();
      return;
    }
    if (this.state === "walk") {
      this.walk.handle(action);
      return;
    }
    if (this.state !== "drive") return;
    const van = this.van;
    if (
      (action === "ignition" && this.note(van.toggleMotor()),
      action === "lights" &&
        ((van.lights = (van.lights + 1) % 3),
        this.note(
          ["Фари вимкнено", "Ближнє світло", "Дальнє світло"][van.lights],
          1.45,
        )),
      action === "horn" &&
        ((this.honk = 0.6),
        ((patrolView = this.patrol.view) == null
          ? undefined
          : patrolView.dist) < 65 && (this.patrol.alert += 0.31)),
      action === "recover")
    ) {
      if (van.speed > 2.3 && van.upright > 0.35) {
        this.note("Перед евакуацією зупини бус");
        return;
      }
      ((this.state = "recover"),
        (this.recovery = 4),
        this.recoveries++,
        this.charge("Евакуація", 120));
    }
  }
  step(isDown, dt = FIXED_STEP) {
    const van = this.van;
    if (this.state === "recover") {
      ((this.time += dt),
        (this.recovery -= dt),
        this.recovery <= 0 &&
          (van.spawn(van.safe),
          (this.state = "drive"),
          this.note("Повернення на дорогу · " + formatMoney(-120))));
      return;
    }
    if (!this.active) return;
    ((this.time += dt),
      (this.noticeTime -= dt),
      (this.honk = Math.max(0, this.honk - dt)),
      (this.open = clamp(
        this.open + dt * (this.gate === "closed" ? 0 : 1.1),
        0,
        1,
      )));
    const prevZ = van.position.z;
    (this.sim.update(van.position.x, van.position.z),
      this.gate === "closed" &&
        Math.abs(van.position.x - CHECKPOINT[0]) < 5.1 &&
        prevZ > CHECKPOINT[1] &&
        prevZ < CHECKPOINT[1] + 4.7 &&
        van.body.velocity.z < -5 &&
        this.openGate("broken"),
      this.walking
        ? (this.walk.step(isDown, dt),
          this.firstTrip || van.resources(dt, 0, 0))
        : (van.drive(isDown, dt), this.sim.world.step(dt), van.after(dt)));
    const { x: x, z: z } = van.position;
    for (const unit of this.units) {
      const prevMode = unit.mode;
      if (
        (unit.step(van, dt),
        prevMode !== "pursuit" &&
          unit.mode === "pursuit" &&
          ((this.wanted = 1), this.note("Патруль помітив бус", 2.5)),
        prevMode === "pursuit" &&
          unit.mode === "return" &&
          this.threat.mode !== "pursuit" &&
          this.note("Патруль відстав"),
        unit.intercept >= 2.7)
      ) {
        (this.charge("Перехоплення", 220),
          this.finish(false, "Патруль заблокував бус"));
        return;
      }
    }
    if (van.impact > 5 && this.time - this.lastHit > 2) {
      const damage = Math.min(160, Math.round(van.impact * 6));
      ((this.lastHit = this.time),
        this.charge("Пошкодження", damage),
        this.note("Зіткнення · " + formatMoney(-damage)));
    }
    if (
      ((van.impact = 0),
      (van.fuel <= 0 && van.speed < 0.45) ||
        (!van.engine && van.battery < 4 && van.speed < 0.45))
    ) {
      (this.charge("Буксирування", 120),
        this.finish(
          false,
          van.fuel ? "Акумулятор розрядився" : "Закінчилося пальне",
        ));
      return;
    }
    if (this.walking) return;
    if (
      this.gate === "closed" &&
      z > CHECKPOINT[1] &&
      z < CHECKPOINT[1] + 13 &&
      Math.abs(x - CHECKPOINT[0]) < 5.15 &&
      van.speed < 5.1
    ) {
      (van.body.velocity.setZero(),
        van.body.angularVelocity.setZero(),
        (this.state = "inspection"));
      return;
    }
    (this.gate === "closed" &&
      prevZ >= CHECKPOINT[1] &&
      z < CHECKPOINT[1] &&
      (x < -23
        ? ((this.bypass = true), this.note("Об’їзну пройдено · до маяка"))
        : this.openGate("broken")),
      this.gate === "closed" &&
        z > CHECKPOINT[1] &&
        (this.bypass = x < -47 && z < 51),
      Math.hypot(x - UNLOAD_POINT[0], z - UNLOAD_POINT[1]) < 10 &&
        van.speed < 2.25 &&
        van.upright > 0.6 &&
        this.finish(
          true,
          this.gate === "broken"
            ? "Доставлено після прориву"
            : this.gate === "clear"
              ? "Рейс завершено"
              : "Доставлено в обхід КПП",
        ));
  }
  dispose() {
    (this.van.car.removeFromWorld(this.sim.world),
      this.sim.world.removeBody(this.terrain.body));
  }
}

export { Trip };
