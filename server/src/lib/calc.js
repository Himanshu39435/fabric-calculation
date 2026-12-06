// Fabric calculation. Works in integers (centimetres, ratio x100) to avoid rounding errors.
const toInt = (n) => Math.round(Number(n) * 100);

/** Largest-remainder split of `total` pieces by ratio. The result always sums to `total`. */
function split(total, ratios, sumRatio) {
  const parts = ratios.map((r, i) => {
    const exact = total * r;
    return { i, qty: Math.floor(exact / sumRatio), rem: exact % sumRatio };
  });
  let left = total - parts.reduce((s, p) => s + p.qty, 0);
  // Ties go to the size listed first.
  for (const p of [...parts].sort((a, b) => b.rem - a.rem || a.i - b.i)) {
    if (left-- <= 0) break;
    p.qty += 1;
  }
  return parts.map((p) => p.qty);
}

export function calculate(meters, sizes) {
  if (!(Number(meters) > 0)) throw new Error('Fabric meters must be greater than 0');
  if (!sizes?.length) throw new Error('The design has no sizes');
  const fabric = toInt(meters);
  const ratios = sizes.map((s) => toInt(s.ratio));
  const perPc = sizes.map((s) => toInt(s.meters_per_pc));
  if (ratios.some((r) => !(r > 0)) || perPc.some((m) => !(m > 0))) {
    throw new Error('Ratio and meters per pc must be greater than 0');
  }
  const sumRatio = ratios.reduce((a, b) => a + b, 0);
  const weighted = ratios.reduce((s, r, i) => s + r * perPc[i], 0);

  // total = floor(fabric / (weighted / sumRatio))
  let total = Number((BigInt(fabric) * BigInt(sumRatio)) / BigInt(weighted));
  let qty = split(total, ratios, sumRatio);
  const usedCm = (q) => q.reduce((s, n, i) => s + n * perPc[i], 0);
  // With different meters per size, rounding could need more cloth than given: step down until it fits.
  while (total > 0 && usedCm(qty) > fabric) {
    total -= 1;
    qty = split(total, ratios, sumRatio);
  }
  const used = usedCm(qty);
  return {
    meters: fabric / 100,
    averageMeters: weighted / sumRatio / 100,
    totalPcs: total,
    usedMeters: used / 100,
    leftoverMeters: (fabric - used) / 100,
    items: sizes.map((s, i) => ({
      size: s.size,
      ratio: ratios[i] / 100,
      meters_per_pc: perPc[i] / 100,
      pcs: qty[i],
    })),
  };
}
