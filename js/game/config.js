/*
 * Налаштування ігрового балансу в одному місці: штрафи, правила КПП,
 * параметри фургона, патруля й пішого режиму. Щоб змінити баланс,
 * правити варто тут, а не шукати числа по коду.
 */

/** Штрафи й витрати рейсу: причина (як у підсумку рейсу) і сума в доларах. */
export const FINES = Object.freeze({
  barrier: { reason: "Збитий шлагбаум", amount: 220 },
  confiscation: { reason: "Конфіскація на КПП", amount: 220 },
  bribe: { reason: "Хабар", amount: 160 },
  bribeRefused: { reason: "Відмова інспектора", amount: 220 },
  interception: { reason: "Перехоплення", amount: 220 },
  evacuation: { reason: "Евакуація", amount: 120 },
  towing: { reason: "Буксирування", amount: 120 },
  /** Пошкодження: сума = сила удару × perImpact, але не більше max. */
  damage: { reason: "Пошкодження", perImpact: 6, max: 160 },
});

/** Правила КПП і огляду. */
export const INSPECTION = Object.freeze({
  /** Імовірність огляду = ризик бази + внески, обмежена [min, max]. */
  risk: { wanted: 0.25, illegal: 0.18, legal: 0.049, min: 0.07, max: 0.96 },
  /** Шанс, що хабар візьмуть = base − ризик бази × depotRisk − розшук × wanted. */
  bribe: { base: 0.83, depotRisk: 0.55, wanted: 0.21, min: 0.23, max: 0.86 },
  /** Зона перед шлагбаумом, де бус зупиняють на огляд. */
  zone: { halfWidth: 5.15, depth: 13, maxSpeed: 5.1 },
  /** Таран шлагбаума на швидкості: смуга перед ним і мінімальна швидкість (м/с). */
  ram: { halfWidth: 5.1, depth: 4.7, minSpeed: 5 },
  /** Західніше цієї лінії перетин КПП зараховується як об'їзд. */
  bypassMaxX: -23,
  /** Прямокутник, у якому бус вважається на об'їзній дорозі. */
  bypassRoute: { maxX: -47, maxZ: 51 },
  /** Швидкість підняття шлагбаума (частка за секунду). */
  gateOpenRate: 1.1,
});

/** Загальні правила рейсу. */
export const TRIP = Object.freeze({
  /** Скільки кроків фізики «осідає» бус на старті, перш ніж віддати керування. */
  settleSteps: 96,
  /** Тривалість евакуації, с. */
  evacuationSeconds: 4,
  /** Евакуація заборонена, якщо бус стоїть на колесах і їде швидше (м/с). */
  evacuationMaxSpeed: 2.3,
  evacuationMinUpright: 0.35,
  /** Скільки секунд звучить сигнал і як він тривожить патруль. */
  honkSeconds: 0.6,
  honkAlertRange: 65,
  honkAlertBoost: 0.31,
  /** Удар, сильніший за цей, коштує грошей; не частіше одного разу за cooldown секунд. */
  damageImpact: 5,
  damageCooldown: 2,
  /** Бус «застряг», якщо стоїть повільніше за це (м/с) без пального чи заряду. */
  strandedSpeed: 0.45,
  /** Патруль блокує бус, коли лічильник перехоплення досягає цього значення. */
  interceptLimit: 2.7,
  /** Фініш: радіус зеленого кола, макс. швидкість і мінімальна «вертикальність». */
  unload: { radius: 10, maxSpeed: 2.25, minUpright: 0.6 },
  /** Вийти з буса можна лише коли він майже стоїть на всіх колесах. */
  exit: {
    maxSpeed: 0.52,
    maxVerticalSpeed: 0.5,
    minWheels: 3,
    minUpright: 0.67,
  },
});

/** Фургон: ресурси, двигун, гальма. */
export const VAN = Object.freeze({
  fuel: 8,
  battery: 86,
  temp: 66,
  /** Двигун глухне від перегріву і не заводиться, доки не охолоне. */
  overheatTemp: 118,
  restartTemp: 94,
  /** Вище цієї температури двигун втрачає потужність. */
  hotTemp: 108,
  hotPowerFactor: 0.71,
  /** Акумулятор нижче цього рівня не заведе двигун. */
  minStartBattery: 4,
  startBatteryCost: 3.5,
  /** Максимальна швидкість (м/с) для заднього ходу, пониженої й прямої передачі. */
  topSpeed: { reverse: 7, low: 10, normal: 31 },
  /** Максимальна сила двигуна на пониженій і прямій передачі. */
  engineForce: { low: 14100, normal: 8330 },
  brakeForce: 4850,
  handbrakeRear: 9050,
  handbrakeFront: 4e3,
});

/** Патруль. */
export const PATROL = Object.freeze({
  speed: 10.6,
  /** Через скільки секунд без контакту погоня припиняється. */
  loseAfter: 4.6,
  /** На такій відстані (м) патруль втрачає бус, навіть якщо бачить. */
  loseDistance: 104,
  /** Перехоплення: ближче за distance, бус повільніший за vanSpeed. */
  intercept: { distance: 8, vanSpeed: 1.85, max: 3, decay: 0.84 },
});

/** Пішки. */
export const WALK = Object.freeze({
  speed: 3.35,
  runSpeed: 6.5,
  mudFactor: 0.55,
  jumpSpeed: 5.35,
  gravity: 15.8,
  /** Звідки можна сісти в бус. */
  boardDistance: 1.93,
});
