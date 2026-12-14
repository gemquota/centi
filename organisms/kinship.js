// Pedigree-aware kinship coefficients (Wright's numerator relationship convention).
// The index is immutable with respect to source records and memoises pair queries.
const idOf = value => value && typeof value === "object" ? value.id : value;
const pairKey = (a, b) => {
  if (typeof a === "number" && typeof b === "number") {
    if (Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 && a < 67108864 && b < 67108864) {
      return a < b ? a * 67108864 + b : b * 67108864 + a;
    }
    return a < b ? `n:${a}|n:${b}` : `n:${b}|n:${a}`;
  }
  const x = JSON.stringify([typeof a, a]), y = JSON.stringify([typeof b, b]);
  return x < y ? x + "|" + y : y + "|" + x;
};

export function createKinshipIndex(records = [], { maxDepth = 64 } = {}) {
  const pedigree = new Map();
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (!record || record.id == null) continue;
    const raw = record.parents;
    if (!raw || !raw.length) continue;
    let p0 = null, p1 = null, extra = null;
    for (let j = 0; j < raw.length; j++) {
      const id = raw[j];
      if (id == null || id === record.id) continue;
      if (p0 === null) p0 = id;
      else if (id !== p0) {
        if (p1 === null) p1 = id;
        else if (id !== p1) {
          if (!extra) extra = [p0, p1];
          if (!extra.includes(id)) extra.push(id);
        }
      }
    }
    if (extra) pedigree.set(record.id, extra);
    else if (p1 !== null) pedigree.set(record.id, [p0, p1]);
    else if (p0 !== null) pedigree.set(record.id, [p0]);
  }

  const memo = new Map();
  const active = new Set();
  function coefficient(first, second, depth = 0) {
    const a = idOf(first), b = idOf(second);
    if (a == null || b == null || depth > maxDepth) return 0;
    const parentsA = pedigree.get(a);
    const parentsB = pedigree.get(b);
    // Fast-path: two distinct founders with no recorded parents are unrelated.
    if (a !== b && !parentsA && !parentsB) return 0;
    if (a === b && !parentsA) return 0.5;

    const key = pairKey(a, b);
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    if (active.has(key)) return 0;
    active.add(key);

    let value = 0;
    if (a === b) {
      const inbreeding = parentsA.length >= 2
        ? coefficient(parentsA[0], parentsA[1], depth + 1)
        : 0;
      value = (1 + inbreeding) * 0.5;
    } else if (parentsA) {
      value = (coefficient(parentsA[0], b, depth + 1)
        + (parentsA[1] == null ? 0 : coefficient(parentsA[1], b, depth + 1))) * 0.5;
    } else if (parentsB) {
      value = (coefficient(a, parentsB[0], depth + 1)
        + (parentsB[1] == null ? 0 : coefficient(a, parentsB[1], depth + 1))) * 0.5;
    }
    active.delete(key);
    value = value < 0 ? 0 : value > 1 ? 1 : value;
    memo.set(key, value);
    return value;
  }

  return Object.freeze({
    coefficient: (a, b) => coefficient(a, b),
    inbreeding: (a, b) => coefficient(a, b),
    relatedness: (a, b) => Math.min(1, 2 * coefficient(a, b)),
    size: pedigree.size
  });
}

function kinshipCoefficient(first, second, index) {
  if (!index || typeof index.coefficient !== "function") {
    throw new TypeError("A kinship index created from pedigree records is required");
  }
  return index.coefficient(first, second);
}

export function inbreedingCoefficient(firstParent, secondParent, index) {
  return kinshipCoefficient(firstParent, secondParent, index);
}

export function summarizeKinship(population, index) {
  const living = (population || []).filter(record => record && !record.dead);
  let pairs = 0, relatedPairs = 0, coefficientTotal = 0, maxCoefficient = 0;
  for (let i = 0; i < living.length; i++) {
    for (let j = i + 1; j < living.length; j++) {
      const value = kinshipCoefficient(living[i], living[j], index);
      pairs++;
      coefficientTotal += value;
      if (value > 0) relatedPairs++;
      maxCoefficient = Math.max(maxCoefficient, value);
    }
  }
  return {
    individuals: living.length,
    pairs,
    relatedPairs,
    meanKinship: pairs ? coefficientTotal / pairs : 0,
    maxKinship: maxCoefficient
  };
}
