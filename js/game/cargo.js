/*
 * Вантаж: товари, маса, розкладка ящиків у кузові, центр мас і тензор інерції.
 */
const GOODS = [
  { name: "Соління", kg: 155, price: 105, color: "#9ec67f", legal: true },
  { name: "Іграшки", kg: 48, price: 70, color: "#62bdda", legal: true },
  { name: "Електроніка", kg: 114, price: 225, color: "#e0a262", legal: true },
  {
    name: "Нелегальні ліки",
    kg: 86,
    price: 380,
    color: "#e57467",
    legal: false,
  },
  {
    name: "Тіньові зливки",
    kg: 325,
    price: 620,
    color: "#bc96e2",
    legal: false,
  },
];

const VAN_MASS = 1760;
const MAX_CARGO_KG = 1250;

const formatMoney = (amount) =>
  (amount < 0 ? "-" : "") + "$" + Math.abs(Math.round(amount));

function computeLoad(slots, depot, declareIllegal = true) {
  const crates = [];
  let kg = 0;
  let legalCount = 0;
  let value = 0;
  let illegalCount = 0;
  let com = { x: 0, y: 0, z: 0 };
  slots.forEach((sku, slot) => {
    if (sku < 0) {
      return;
    }
    const good = GOODS[sku];
    const goodKg = good.kg;
    const pos = {
      x: slot % 2 ? 0.49 : -0.49,
      y: 0.424,
      z: -0.36 + 0.91 * Math.floor(slot / 2),
    };
    crates.push({
      ...good,
      sku: sku,
      pos: pos,
      slot: slot,
    });
    kg += goodKg;
    value += good.price;
    if (good.legal) {
      legalCount++;
    } else {
      illegalCount++;
    }
    for (const axis of ["x", "y", "z"]) {
      com[axis] += goodKg * pos[axis];
    }
  });
  const mass = kg + VAN_MASS;
  for (const axis of ["x", "y", "z"]) {
    com[axis] /= mass;
  }
  const declared = crates
    .filter((crate) => crate.legal || declareIllegal)
    .map((crate) => crate.sku);
  return {
    crates: crates,
    kg: kg,
    mass: mass,
    com: com,
    declared: declared,
    legal: legalCount,
    illegal: illegalCount,
    price: Math.round(value * depot.rate),
  };
}

function computeInertia({ crates: crates, com: com }) {
  const inertia = [0, 0, 0];
  function addBox(mass, w, h, l, { x: x, y: y, z: z }) {
    x -= com.x;
    y -= com.y;
    z -= com.z;
    inertia[0] += mass * ((h * h + l * l) / 12 + y * y + z * z);
    inertia[1] += mass * ((w * w + l * l) / 12 + x * x + z * z);
    inertia[2] += mass * ((w * w + h * h) / 12 + x * x + y * y);
  }
  addBox(VAN_MASS, 2.08, 1.89, 4.92, { x: 0, y: 0, z: 0 });
  for (const crate of crates) {
    addBox(crate.kg, 0.82, 0.77, 0.81, crate.pos);
  }
  return inertia;
}

export { computeInertia, computeLoad, formatMoney, GOODS, MAX_CARGO_KG };
