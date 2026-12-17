/*
 * Рейс (ігрова сесія): зв'язує рельєф, фургон, патруль, вантаж і героя.
 * Тут кінцевий автомат станів (states.js), обробка дій гравця й крок симуляції.
 * Правила КПП — у checkpoint.js, витрати — у ledger.js, числа балансу — у config.js.
 */
import { Body, Box, Vec3 } from "cannon-es";
import { clamp } from "./utils.js";
import { CHECKPOINT, UNLOAD_POINT } from "./map.js";
import { WalkMode } from "./walk.js";
import { computeLoad, formatMoney, MAX_CARGO_KG } from "./cargo.js";
import { FIXED_STEP, Van } from "./van.js";
import { PatrolCar, PatrolMode } from "./patrol.js";
import { Ledger } from "./ledger.js";
import { FINES, INSPECTION, TRIP, VAN } from "./config.js";
import { isActiveState, TripState } from "./states.js";
import {
  bribeChance,
  canUnload,
  crossedCheckpointLine,
  deliveryTitle,
  Gate,
  inInspectionZone,
  inspectionRisk,
  isBypassCrossing,
  isRammingBarrier,
  onBypassRoute,
  resolveInspection,
} from "./checkpoint.js";

const LIGHT_NOTES = ["Фари вимкнено", "Ближнє світло", "Дальнє світло"];

/** Під час «осідання» на старті тримаємо лише ручник. */
const holdHandbrake = (action) => action === "hand";

class Trip {
  /**
   * @param terrain   спільний рельєф (Terrain)
   * @param depot     база відправлення (запис із DEPOTS)
   * @param slots     вміст кузова: індекс товару в GOODS або -1 для кожного місця
   * @param declareIllegal  чи вписано заборонений товар у накладну
   * @param random    генератор випадковості (у тестах — детермінований)
   * @param driverId  обраний водій (індекс у DRIVERS)
   */
  constructor(
    terrain,
    depot,
    slots,
    declareIllegal,
    random = Math.random,
    driverId = 0,
  ) {
    this.terrain = terrain;
    this.depot = depot;
    this.declare = declareIllegal;
    this.random = random;
    this.load = computeLoad(slots, depot, declareIllegal);
    if (this.load.kg > MAX_CARGO_KG || !this.load.kg) {
      throw Error("Невірна маса вантажу");
    }

    this.sim = terrain.physics();
    const world = this.sim.world;
    this.van = new Van(terrain, world, depot, this.load);
    this.patrol = new PatrolCar(terrain, world);
    this.guard = new PatrolCar(terrain, world, true);
    this.units = [this.patrol, this.guard];
    this.barrier = createBarrier(terrain);
    world.addBody(this.barrier);

    this.time = 0;
    this.state = TripState.DRIVE;
    /** Куди повернутися після паузи. */
    this.returnTo = TripState.DRIVE;
    this.gate = Gate.CLOSED;
    /** Анімація підняття шлагбаума, 0…1. */
    this.open = 0;
    this.ledger = new Ledger();
    /** 1, якщо бус у розшуку (помітив патруль або прорвав КПП). */
    this.wanted = 0;
    /** Підказка на екрані й скільки секунд її ще показувати. */
    this.brief = "";
    this.noticeTime = 0;
    /** Скільки секунд лишилось до кінця евакуації. */
    this.recovery = 0;
    this.lastHit = -20;
    /** Скільки ще секунд звучить сигнал. */
    this.honk = 0;
    /** Бус обминув КПП об'їзною дорогою. */
    this.bypass = false;

    this.settleVan();

    this.walk = new WalkMode(this, driverId);
    this.walking = true;
    this.firstTrip = true;
    this.state = TripState.WALK;
    this.van.engine = false;
    this.van.lights = 0;
    this.van.park();
  }

  /** Даємо бусу кілька кроків фізики, щоб він сів на підвіску біля складу. */
  settleVan() {
    const world = this.sim.world;
    this.sim.update(this.depot.x, this.depot.z);
    for (let i = 0; i < TRIP.settleSteps; i++) {
      this.van.drive(holdHandbrake, FIXED_STEP);
      world.step(FIXED_STEP);
      this.van.after(FIXED_STEP);
    }
    this.van.travel = 0;
    this.van.impact = 0;
  }

  // ── Похідні значення ──────────────────────────────────────────────

  get active() {
    return isActiveState(this.state);
  }

  /** Найнебезпечніша з машин: та, що женеться, а якщо обидві — ближча. */
  get threat() {
    if (this.guard.mode !== PatrolMode.PURSUIT) return this.patrol;
    const patrolCloser =
      this.patrol.mode === PatrolMode.PURSUIT &&
      this.patrol.view?.dist < this.guard.view?.dist;
    return patrolCloser ? this.patrol : this.guard;
  }

  /** Сума всіх витрат рейсу. */
  get costs() {
    return this.ledger.total;
  }

  /** Записи витрат [причина, сума] (для сумісності й підсумку рейсу). */
  get fines() {
    return this.ledger.entries;
  }

  /** Імовірність, що на огляді знайдуть прихований вантаж. */
  get risk() {
    return inspectionRisk(this.depot.risk, this.wanted, this.load);
  }

  /** Шанс, що інспектор візьме хабар. */
  get bribery() {
    return bribeChance(this.depot.risk, this.wanted);
  }

  /** Куди зараз їхати: до КПП, а після нього (чи об'їзду) — на розвантаження. */
  get goal() {
    return this.gate === Gate.CLOSED && !this.bypass
      ? CHECKPOINT
      : UNLOAD_POINT;
  }

  // ── Події ─────────────────────────────────────────────────────────

  note(text, seconds = 3) {
    this.brief = text;
    this.noticeTime = seconds;
  }

  /** Записати витрату: запис із FINES або причина й сума окремо. */
  charge(fine, amount) {
    this.ledger.charge(fine, amount);
  }

  finish(success, title) {
    const gross = success ? this.load.price : 0;
    this.result = { success, title, gross, net: gross - this.costs };
    this.state = TripState.RESULT;
  }

  pause() {
    this.walk.stop();
    if (this.state === TripState.PAUSE) {
      this.state = this.returnTo;
    } else if (
      [TripState.DRIVE, TripState.WALK, TripState.MAP].includes(this.state)
    ) {
      this.returnTo = this.state;
      this.state = TripState.PAUSE;
    }
  }

  openGate(how) {
    this.gate = how;
    this.sim.world.removeBody(this.barrier);
    this.state = TripState.DRIVE;
    if (how === Gate.BROKEN) {
      this.charge(FINES.barrier);
      this.wanted = 1;
      this.guard.pursue();
      this.note("Перехоплення · їдь до зеленого маяка", 4);
    } else {
      if (this.patrol.mode === PatrolMode.PURSUIT) this.patrol.release();
      this.note("Проїзд дозволено · їдь на розвантаження", 4);
    }
  }

  // ── Дії гравця ────────────────────────────────────────────────────

  /** Сісти в бус (пішки) або вийти з нього (за кермом). */
  board() {
    if (this.walking) this.enterVan();
    else this.exitVan();
  }

  enterVan() {
    const van = this.van;
    if (!this.walk.canBoard) {
      this.note("Підійди ближче до буса", 1.6);
      return;
    }
    if (this.firstTrip) {
      van.engine = true;
      van.lights = 1;
      this.firstTrip = false;
      this.note("Доставка на північ · зелений маяк", 3);
    } else {
      this.note(van.engine ? "За кермом" : "Двигун заглушено", 1.6);
    }
    van.park();
    this.walk.stop();
    this.walking = false;
    this.state = TripState.DRIVE;
    this.walk.torch = false;
  }

  exitVan() {
    const van = this.van;
    const { exit } = TRIP;
    if (van.upright < exit.minUpright) {
      this.note("Спочатку постав бус на колеса");
      return;
    }
    if (
      van.speed > exit.maxSpeed ||
      Math.abs(van.body.velocity.y) > exit.maxVerticalSpeed ||
      van.support < exit.minWheels
    ) {
      this.note("Зупини бус, щоб вийти", 1.7);
      return;
    }
    if (!this.walk.place()) {
      this.note("Немає місця, щоб відчинити двері");
      return;
    }
    van.park();
    this.walking = true;
    this.state = TripState.WALK;
    this.note(
      van.engine ? "Бус на ручнику · двигун працює" : "Бус на ручнику",
      2,
    );
  }

  /** Вибір на огляді: документи, хабар або прорив. */
  choice(option) {
    if (this.state !== TripState.INSPECTION) return;
    const outcome = resolveInspection(option, {
      load: this.load,
      risk: this.risk,
      bribery: this.bribery,
      random: this.random,
    });
    if (!outcome) return;
    for (const fine of outcome.fines) this.charge(fine);
    if (outcome.failure) this.finish(false, outcome.failure);
    else this.openGate(outcome.gate);
  }

  /** Обробка дії гравця (назви дій — ключі CONTROLS). */
  action(action) {
    if (action === "pause") {
      this.pause();
      return;
    }
    if (this.state === TripState.INSPECTION) {
      this.choice(action);
      return;
    }
    if (action === "map" && (this.active || this.state === TripState.MAP)) {
      this.toggleMap();
      return;
    }
    if (action === "board" && this.active) {
      this.board();
      return;
    }
    if (this.state === TripState.WALK) {
      this.walk.handle(action);
      return;
    }
    if (this.state === TripState.DRIVE) this.driveAction(action);
  }

  toggleMap() {
    this.walk.stop();
    if (this.state !== TripState.MAP) this.state = TripState.MAP;
    else this.state = this.walking ? TripState.WALK : TripState.DRIVE;
  }

  /** Дії за кермом: двигун, фари, сигнал, евакуація. */
  driveAction(action) {
    const van = this.van;
    if (action === "ignition") {
      this.note(van.toggleMotor());
    }
    if (action === "lights") {
      van.lights = (van.lights + 1) % 3;
      this.note(LIGHT_NOTES[van.lights], 1.45);
    }
    if (action === "horn") {
      this.honk = TRIP.honkSeconds;
      if (this.patrol.view?.dist < TRIP.honkAlertRange) {
        this.patrol.alert += TRIP.honkAlertBoost;
      }
    }
    if (action === "recover") this.startRecovery();
  }

  startRecovery() {
    const van = this.van;
    if (
      van.speed > TRIP.evacuationMaxSpeed &&
      van.upright > TRIP.evacuationMinUpright
    ) {
      this.note("Перед евакуацією зупини бус");
      return;
    }
    this.state = TripState.RECOVER;
    this.recovery = TRIP.evacuationSeconds;
    this.charge(FINES.evacuation);
  }

  // ── Крок симуляції ────────────────────────────────────────────────

  /**
   * Один фіксований крок симуляції.
   * @param isDown (action) => true, якщо клавіша дії затиснута
   */
  step(isDown, dt = FIXED_STEP) {
    if (this.state === TripState.RECOVER) {
      this.stepRecovery(dt);
      return;
    }
    if (!this.active) return;

    this.tickTimers(dt);
    const van = this.van;
    const prevZ = van.position.z;
    this.sim.update(van.position.x, van.position.z);
    if (
      this.gate === Gate.CLOSED &&
      isRammingBarrier(van.position.x, prevZ, van.body.velocity.z)
    ) {
      this.openGate(Gate.BROKEN);
    }
    this.moveVanOrHero(isDown, dt);

    const { x, z } = van.position;
    if (this.stepPatrols(dt)) return;
    this.checkCollision();
    if (this.checkStranded()) return;
    if (this.walking) return;
    if (this.checkCheckpoint(x, z, prevZ)) return;
    if (canUnload(x, z, van.speed, van.upright)) {
      this.finish(true, deliveryTitle(this.gate));
    }
  }

  stepRecovery(dt) {
    this.time += dt;
    this.recovery -= dt;
    if (this.recovery <= 0) {
      this.van.spawn(this.van.safe);
      this.state = TripState.DRIVE;
      this.note(
        "Повернення на дорогу · " + formatMoney(-FINES.evacuation.amount),
      );
    }
  }

  tickTimers(dt) {
    this.time += dt;
    this.noticeTime -= dt;
    this.honk = Math.max(0, this.honk - dt);
    const openRate = this.gate === Gate.CLOSED ? 0 : INSPECTION.gateOpenRate;
    this.open = clamp(this.open + dt * openRate, 0, 1);
  }

  moveVanOrHero(isDown, dt) {
    const van = this.van;
    if (this.walking) {
      this.walk.step(isDown, dt);
      // Якщо двигун лишили працювати на стоянці, він і далі їсть пальне й гріється.
      if (!this.firstTrip) van.resources(dt, 0, 0);
    } else {
      van.drive(isDown, dt);
      this.sim.world.step(dt);
      van.after(dt);
    }
  }

  /** Крок патрулів. Повертає true, якщо бус перехопили й рейс завершено. */
  stepPatrols(dt) {
    for (const unit of this.units) {
      const prevMode = unit.mode;
      unit.step(this.van, dt);
      if (prevMode !== PatrolMode.PURSUIT && unit.mode === PatrolMode.PURSUIT) {
        this.wanted = 1;
        this.note("Патруль помітив бус", 2.5);
      }
      if (
        prevMode === PatrolMode.PURSUIT &&
        unit.mode === PatrolMode.RETURN &&
        this.threat.mode !== PatrolMode.PURSUIT
      ) {
        this.note("Патруль відстав");
      }
      if (unit.intercept >= TRIP.interceptLimit) {
        this.charge(FINES.interception);
        this.finish(false, "Патруль заблокував бус");
        return true;
      }
    }
    return false;
  }

  /** Сильний удар коштує грошей (не частіше, ніж раз на кілька секунд). */
  checkCollision() {
    const van = this.van;
    if (
      van.impact > TRIP.damageImpact &&
      this.time - this.lastHit > TRIP.damageCooldown
    ) {
      const { damage } = FINES;
      const amount = Math.min(
        damage.max,
        Math.round(van.impact * damage.perImpact),
      );
      this.lastHit = this.time;
      this.charge(damage, amount);
      this.note("Зіткнення · " + formatMoney(-amount));
    }
    van.impact = 0;
  }

  /** Бус став без пального чи заряду — рейс закінчено буксируванням. */
  checkStranded() {
    const van = this.van;
    const stopped = van.speed < TRIP.strandedSpeed;
    const noFuel = van.fuel <= 0 && stopped;
    const deadBattery =
      !van.engine && van.battery < VAN.minStartBattery && stopped;
    if (!noFuel && !deadBattery) return false;
    this.charge(FINES.towing);
    this.finish(
      false,
      van.fuel ? "Акумулятор розрядився" : "Закінчилося пальне",
    );
    return true;
  }

  /** Огляд, прорив чи об'їзд КПП. Повертає true, якщо почався огляд. */
  checkCheckpoint(x, z, prevZ) {
    if (this.gate !== Gate.CLOSED) return false;
    const van = this.van;
    if (inInspectionZone(x, z, van.speed)) {
      van.body.velocity.setZero();
      van.body.angularVelocity.setZero();
      this.state = TripState.INSPECTION;
      return true;
    }
    if (crossedCheckpointLine(prevZ, z)) {
      if (isBypassCrossing(x)) {
        this.bypass = true;
        this.note("Об’їзну пройдено · до маяка");
      } else {
        this.openGate(Gate.BROKEN);
      }
    }
    if (this.gate === Gate.CLOSED && z > CHECKPOINT[1]) {
      this.bypass = onBypassRoute(x, z);
    }
    return false;
  }

  /** Прибрати фізичні тіла рейсу зі світу (перед новим рейсом чи виходом у меню). */
  dispose() {
    this.van.car.removeFromWorld(this.sim.world);
    this.sim.world.removeBody(this.terrain.body);
  }
}

/** Фізичний шлагбаум КПП: тонка статична балка поперек дороги. */
function createBarrier(terrain) {
  return new Body({
    mass: 0,
    position: new Vec3(
      CHECKPOINT[0],
      terrain.height(...CHECKPOINT) + 1.02,
      CHECKPOINT[1],
    ),
    shape: new Box(new Vec3(5.15, 0.123, 0.12)),
  });
}

export { Trip, TripState };
