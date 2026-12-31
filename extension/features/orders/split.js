// @ts-check
// One amount shared over an order's lines, to the grosz / cent (pure): shipping equally, a discount by what each
// line cost.

const cents = (x) => Math.round((Number(x) || 0) * 100);

/** amount split into n parts that add up exactly (the first ones get the leftover grosz / cent). */
export function split(amount, n) {
  if (!n) return [];
  const all = cents(amount);
  const base = Math.floor(all / n);
  return Array.from({ length: n }, (_, i) => (base + (i < all - base * n ? 1 : 0)) / 100);
}

/**
 * amount split by what each line cost (100 of 400 zł takes a quarter of the discount), adding up exactly. A free line
 * takes nothing, and never more is taken off than the lines cost.
 * @param {number} amount @param {number[]} costs
 */
export function splitByCost(amount, costs) {
  const each = costs.map((c) => Math.max(0, cents(c)));
  const sum = each.reduce((a, b) => a + b, 0);
  const all = Math.min(cents(amount), sum);
  if (all <= 0) return costs.map(() => 0);
  const exact = each.map((c) => (all * c) / sum);
  const out = exact.map(Math.floor);
  // the leftover cents go to the lines that lost most to rounding
  const order = exact.map((x, i) => ({ i, rest: x - out[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  const left = all - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < left; k++) out[order[k].i] += 1;
  return out.map((c) => c / 100);
}
