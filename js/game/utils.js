/*
 * Математичні помічники: clamp, smoothstep і детермінований генератор випадкових чисел.
 */
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

const smoothstep = (edge0, edge1, x) => {
  let t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

function seededRandom(state) {
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export { clamp, seededRandom, smoothstep };
